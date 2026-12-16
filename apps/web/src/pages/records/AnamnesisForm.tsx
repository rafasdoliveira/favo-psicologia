import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ANAMNESIS_MESSAGES,
  ANAMNESIS_QUESTIONS,
  ANAMNESIS_SECTIONS,
  anamnesisSaveSchema,
  AUTH_MESSAGES,
  formatPhone,
  validate,
} from '@favo/shared'
import type { Anamnesis, AnamnesisAnswers, AnamnesisQuestion, Patient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { useSaveAnamnesis } from '@/hooks/mutations/useSaveAnamnesis'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { ApiRequestError } from '@/lib/api'
import { PatientIdentification } from './PatientIdentification'
import { QuestionField } from './QuestionField'

const LAST = ANAMNESIS_SECTIONS.length

/** The number of the section in the URL, 1 when it is not one (AC-17). */
function readSection(value: string | null) {
  const section = value && /^\d{1,2}$/.test(value) ? Number(value) : 1
  return section >= 1 && section <= LAST ? section : 1
}

function sectionOf(question: AnamnesisQuestion) {
  return ANAMNESIS_SECTIONS.findIndex((section) => section.questions.includes(question)) + 1
}

/** The stored answers as they are typed. */
function toForm(answers: AnamnesisAnswers): AnamnesisAnswers {
  const phones = ANAMNESIS_QUESTIONS.filter(({ id, kind }) => kind === 'phone' && answers[id])
  return { ...answers, ...Object.fromEntries(phones.map(({ id }) => [id, formatPhone(answers[id])])) }
}

/** The messages of the API by question, without the `answers.` of the path. */
function byQuestion(fields: Record<string, string>) {
  return Object.fromEntries(Object.entries(fields).map(([path, message]) => [path.replace(/^answers\./, ''), message]))
}

interface AnamnesisFormProps {
  patient: Patient
  anamnesis: Anamnesis
  onFinished: () => void
}

export function AnamnesisForm({ patient, anamnesis, onFinished }: Readonly<AnamnesisFormProps>) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const number = readSection(params.get('section'))
  const section = ANAMNESIS_SECTIONS[number - 1]

  const [answers, setAnswers] = useState(() => toForm(anamnesis.answers))
  const [stored, setStored] = useState(answers)
  const [revision, setRevision] = useState(anamnesis.revision)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const save = useSaveAnamnesis(patient.id)

  const unsaved = ANAMNESIS_QUESTIONS.some(({ id }) => (answers[id] ?? '') !== (stored[id] ?? ''))
  useUnsavedChanges(unsaved)

  // A new section starts from its title, for the keyboard and the screen reader too
  const title = useRef<HTMLHeadingElement>(null)
  const shown = useRef(number)
  useEffect(() => {
    if (shown.current === number) return
    shown.current = number
    title.current?.focus()
  }, [number])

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

  const open = (target: number) => setParams({ section: String(target) })

  const showErrors = (fields: Record<string, string>) => {
    const found = byQuestion(fields)
    setErrors(found)
    const first = ANAMNESIS_QUESTIONS.find(({ id }) => found[id])
    const isMissing = Object.values(found).includes(ANAMNESIS_MESSAGES.required)
    setFormError(isMissing ? '' : AUTH_MESSAGES.invalidData)
    if (first && sectionOf(first) !== number) open(sectionOf(first))
  }

  /** True when the answers were stored and the page is still open, to go on from here. */
  const submit = async (finish = false) => {
    setFormError('')
    setErrors({})
    const broken = brokenDates()
    if (Object.keys(broken).length > 0) {
      showErrors(broken)
      return false
    }
    const result = validate(anamnesisSaveSchema, { revision, answers, finish })
    if (!result.success) {
      showErrors(result.fields)
      return false
    }
    try {
      const saved = await save.mutateAsync(result.data)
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

  const moveTo = async (target: number) => {
    const nothingToSave = !unsaved && Object.keys(brokenDates()).length === 0
    if (nothingToSave || (await submit())) open(target)
  }
  const saveAndLeave = async () => {
    if (await submit()) navigate(`/patients/${patient.id}`, { state: { notice: ANAMNESIS_MESSAGES.saved } })
  }
  const finish = async () => {
    if (await submit(true)) onFinished()
  }

  const change = (id: string, value: string) => {
    setAnswers({ ...answers, [id]: value })
    if (errors[id]) setErrors(Object.fromEntries(Object.entries(errors).filter(([key]) => key !== id)))
  }

  const missing = ANAMNESIS_QUESTIONS.filter(({ id }) => errors[id] === ANAMNESIS_MESSAGES.required)

  return (
    <form ref={form} noValidate onSubmit={(event) => event.preventDefault()} className="space-y-5">
      <nav aria-label="Seções da anamnese">
        <ol className="flex flex-wrap gap-2">
          {ANAMNESIS_SECTIONS.map(({ title: name }, index) => (
            <li key={name}>
              <Button
                type="button"
                size="sm"
                variant={index + 1 === number ? 'default' : 'outline'}
                aria-current={index + 1 === number ? 'step' : undefined}
                disabled={save.isPending}
                onClick={() => index + 1 !== number && void moveTo(index + 1)}
              >
                {index + 1}. {name}
              </Button>
            </li>
          ))}
        </ol>
      </nav>

      {formError && <FormAlert>{formError}</FormAlert>}
      {missing.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {ANAMNESIS_MESSAGES.missing}
          <ul className="list-disc pl-5">
            {missing.map((question) => (
              <li key={question.id}>
                <button type="button" className="text-left underline" onClick={() => open(sectionOf(question))}>
                  {question.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <h2 ref={title} tabIndex={-1} className="text-base font-semibold text-slate-900 focus:outline-none">
        {section.title}
      </h2>
      {number === 1 && <PatientIdentification patient={patient} editable />}

      <fieldset disabled={save.isPending} className="space-y-5">
        <legend className="sr-only">{section.title}</legend>
        {section.questions.map((question) => (
          <QuestionField
            key={question.id}
            question={question}
            value={answers[question.id] ?? ''}
            error={errors[question.id]}
            onChange={(value) => change(question.id, value)}
          />
        ))}

        <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4">
          {number > 1 && (
            <Button type="button" variant="outline" onClick={() => void moveTo(number - 1)}>
              Anterior
            </Button>
          )}
          {number < LAST && (
            <Button type="button" onClick={() => void moveTo(number + 1)}>
              Próxima
            </Button>
          )}
          {number === LAST && (
            <Button type="button" onClick={() => void finish()}>
              Finalizar anamnese
            </Button>
          )}
          <Button type="button" variant="outline" className="sm:ml-auto" onClick={() => void saveAndLeave()}>
            Salvar e continuar depois
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
