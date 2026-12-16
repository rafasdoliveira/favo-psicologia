import { useEffect, useRef, useState } from 'react'
import { ANAMNESIS_MESSAGES, ANAMNESIS_QUESTIONS, AUTH_MESSAGES, formatPhone, sameAnswers } from '@favo/shared'
import type { Anamnesis, AnamnesisAnswers, AnamnesisQuestion, ValidationResult } from '@favo/shared'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { ApiRequestError } from '@/lib/api'

const LEAVE = { description: ANAMNESIS_MESSAGES.leave, stay: 'Continuar preenchendo' }

/** The stored answers as they are typed. */
function toForm(answers: AnamnesisAnswers): AnamnesisAnswers {
  const phones = ANAMNESIS_QUESTIONS.filter(({ id, kind }) => kind === 'phone' && answers[id])
  return { ...answers, ...Object.fromEntries(phones.map(({ id }) => [id, formatPhone(answers[id])])) }
}

/** The messages of the API by question, without the `answers.` of the path. */
function byQuestion(fields: Record<string, string>) {
  return Object.fromEntries(Object.entries(fields).map(([path, message]) => [path.replace(/^answers\./, ''), message]))
}

interface SentAnswers {
  revision: number
  answers: AnamnesisAnswers
}

/**
 * The answers being typed, over the revision they were read from, and their errors. `onError` receives the first
 * question refused, to take her there.
 */
export function useAnamnesisAnswers(anamnesis: Anamnesis, onError: (first: AnamnesisQuestion) => void) {
  const [answers, setAnswers] = useState(() => toForm(anamnesis.answers))
  const [stored, setStored] = useState(answers)
  const [revision, setRevision] = useState(anamnesis.revision)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')

  const unsaved = !sameAnswers(answers, stored)
  useUnsavedChanges(unsaved, LEAVE)

  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // A date typed by halves reaches the page as empty: only the field knows there is something in it
  const form = useRef<HTMLFormElement>(null)
  const brokenDates = () => {
    const inputs = [...(form.current?.querySelectorAll<HTMLInputElement>('input[type="date"]') ?? [])]
    return Object.fromEntries(inputs.filter((input) => input.validity.badInput).map((input) => [input.name, ANAMNESIS_MESSAGES.date]))
  }
  const hasBrokenDate = () => Object.keys(brokenDates()).length > 0

  const showErrors = (fields: Record<string, string>) => {
    const found = byQuestion(fields)
    setErrors(found)
    const isMissing = Object.values(found).includes(ANAMNESIS_MESSAGES.required)
    setFormError(isMissing ? '' : AUTH_MESSAGES.invalidData)
    const first = ANAMNESIS_QUESTIONS.find(({ id }) => found[id])
    if (first) onError(first)
  }

  /** True, with the error on the screen, when there is a date typed by halves. */
  const refuseBrokenDate = () => {
    if (!hasBrokenDate()) return false
    showErrors(brokenDates())
    return true
  }

  /** True when the answers were stored and the page is still open, to go on from here. */
  const submit = async <Data>(check: (sent: SentAnswers) => ValidationResult<Data>, send: (data: Data) => Promise<Anamnesis>) => {
    setFormError('')
    setErrors({})
    if (refuseBrokenDate()) return false
    const result = check({ revision, answers })
    if (!result.success) {
      showErrors(result.fields)
      return false
    }
    try {
      const saved = await send(result.data)
      setRevision(saved.revision)
      setStored(answers)
      return mounted.current
    } catch (error) {
      const refused = error instanceof ApiRequestError && error.status >= 400 && error.status < 500
      if (refused && Object.keys(error.fields).length > 0) showErrors(error.fields)
      else setFormError(refused ? error.message : AUTH_MESSAGES.unexpected)
      return false
    }
  }

  const change = (id: string, value: string) => {
    setAnswers({ ...answers, [id]: value })
    if (errors[id]) setErrors(Object.fromEntries(Object.entries(errors).filter(([key]) => key !== id)))
  }

  return { form, answers, change, errors, formError, unsaved, hasBrokenDate, refuseBrokenDate, submit }
}
