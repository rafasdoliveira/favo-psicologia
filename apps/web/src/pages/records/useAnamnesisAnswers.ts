import { useEffect, useRef, useState } from 'react'
import { ANAMNESIS_MESSAGES, anamnesisQuestions, AUTH_MESSAGES, formatPhone, sameAnswers } from '@favo/shared'
import type { Anamnesis, AnamnesisAnswers, AnamnesisModelId, AnamnesisQuestion, ValidationResult } from '@favo/shared'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { ApiRequestError } from '@/lib/api'

const LEAVE = { description: ANAMNESIS_MESSAGES.leave, stay: 'Continuar preenchendo' }

/** The stored answers as they are typed. */
function toForm(model: AnamnesisModelId, answers: AnamnesisAnswers): AnamnesisAnswers {
  const phones = anamnesisQuestions(model).filter(({ id, kind }) => kind === 'phone' && answers[id])
  return { ...answers, ...Object.fromEntries(phones.map(({ id }) => [id, formatPhone(answers[id])])) }
}

/** The messages of the API by question, without the `answers.` of the path. */
function byQuestion(fields: Record<string, string>) {
  return Object.fromEntries(Object.entries(fields).map(([path, message]) => [path.replace(/^answers\./, ''), message]))
}

interface SentAnswers {
  model: AnamnesisModelId
  revision: number
  answers: AnamnesisAnswers
}

/**
 * The answers being typed, over the revision they were read from, and their errors. `onError` receives the first
 * question refused, to take her there.
 */
export function useAnamnesisAnswers(model: AnamnesisModelId, anamnesis: Anamnesis, onError: (first: AnamnesisQuestion) => void) {
  const [answers, setAnswers] = useState(() => toForm(model, anamnesis.answers))
  const [stored, setStored] = useState(answers)
  const [revision, setRevision] = useState(anamnesis.revision)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  // The buttons save without submitting the form: the key of the alert, for each refusal to be announced
  const [attempt, setAttempt] = useState(0)

  const unsaved = !sameAnswers(answers, stored)
  useUnsavedChanges(unsaved, LEAVE)

  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const showErrors = (fields: Record<string, string>) => {
    const found = byQuestion(fields)
    setErrors(found)
    const isMissing = Object.values(found).includes(ANAMNESIS_MESSAGES.required)
    setFormError(isMissing ? '' : AUTH_MESSAGES.invalidData)
    const first = anamnesisQuestions(model).find(({ id }) => found[id])
    if (first) onError(first)
  }

  /** True when the answers were stored and the page is still open, to go on from here. */
  const submit = async <Data>(check: (sent: SentAnswers) => ValidationResult<Data>, send: (data: Data) => Promise<Anamnesis>) => {
    setAttempt((count) => count + 1)
    setFormError('')
    setErrors({})
    const result = check({ model, revision, answers })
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

  return { answers, stored, change, errors, formError, attempt, unsaved, submit }
}
