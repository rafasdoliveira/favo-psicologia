import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ANAMNESIS_MESSAGES,
  ANAMNESIS_QUESTIONS,
  ANAMNESIS_SECTIONS,
  anamnesisSaveSchema,
  validate,
} from '@favo/shared'
import type { Anamnesis, AnamnesisQuestion, Patient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { notifySuccess } from '@/components/ui/sonner'
import { useSaveAnamnesis } from '@/hooks/mutations/useSaveAnamnesis'
import { PatientIdentification } from './PatientIdentification'
import { PrintButton } from './PrintButton'
import { QuestionField } from './QuestionField'
import { useAnamnesisAnswers } from './useAnamnesisAnswers'

const LAST = ANAMNESIS_SECTIONS.length

/** The number of the section in the URL, 1 when it is not one (AC-17). */
function readSection(value: string | null) {
  const section = value && /^\d{1,2}$/.test(value) ? Number(value) : 1
  return section >= 1 && section <= LAST ? section : 1
}

function sectionOf(question: AnamnesisQuestion) {
  return ANAMNESIS_SECTIONS.findIndex((section) => section.questions.includes(question)) + 1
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

  const save = useSaveAnamnesis(patient.id)

  // A new section starts from its title, for the keyboard and the screen reader too
  const title = useRef<HTMLHeadingElement>(null)
  const shown = useRef(number)
  useEffect(() => {
    if (shown.current === number) return
    shown.current = number
    title.current?.focus()
  }, [number])

  const open = (target: number) => setParams({ section: String(target) })

  const { form, answers, change, errors, formError, unsaved, hasBrokenDate, refuseBrokenDate, submit } = useAnamnesisAnswers(anamnesis, (first) => {
    if (sectionOf(first) !== number) open(sectionOf(first))
  })
  const submitSection = (finish = false) =>
    submit((sent) => validate(anamnesisSaveSchema, { ...sent, finish }), save.mutateAsync)

  const moveTo = async (target: number) => {
    if ((!unsaved && !hasBrokenDate()) || (await submitSection())) open(target)
  }
  const saveAndLeave = async () => {
    if (!(await submitSection())) return
    notifySuccess(ANAMNESIS_MESSAGES.saved)
    navigate(`/patients/${patient.id}`)
  }
  const finish = async () => {
    if (await submitSection(true)) onFinished()
  }

  const missing = ANAMNESIS_QUESTIONS.filter(({ id }) => errors[id] === ANAMNESIS_MESSAGES.required)

  return (
    <form ref={form} noValidate onSubmit={(event) => event.preventDefault()} className="space-y-5 print:hidden">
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
        <div role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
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

      <h2 ref={title} tabIndex={-1} className="text-base font-semibold text-ink focus:outline-none">
        {section.title}
      </h2>
      {number === 1 && <PatientIdentification patient={patient} editable />}

      <fieldset disabled={save.isPending} className="space-y-5">
        <legend className="sr-only">{section.title}</legend>
        <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-2">
          {section.questions.map((question) => (
            <QuestionField
              key={question.id}
              question={question}
              value={answers[question.id] ?? ''}
              error={errors[question.id]}
              onChange={(value) => change(question.id, value)}
            />
          ))}
        </div>

        <div className="flex flex-wrap gap-3 border-t border-line pt-4">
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
          {anamnesis.status !== 'not_started' && <PrintButton disabled={unsaved} onPrint={() => refuseBrokenDate() || window.print()} />}
        </div>
      </fieldset>
    </form>
  )
}
