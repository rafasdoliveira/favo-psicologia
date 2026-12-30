import { useEffect, useId, useRef, type ReactNode, type Ref } from 'react'
import { Check } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ANAMNESIS_MESSAGES,
  ANAMNESIS_MODELS,
  anamnesisQuestions,
  anamnesisSaveSchema,
  validate,
} from '@favo/shared'
import type { Anamnesis, AnamnesisModelId, AnamnesisQuestion, AnamnesisSection, Patient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button, Label } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { notifySuccess } from '@/components/ui/sonner'
import { useSaveAnamnesis } from '@/hooks/mutations/useSaveAnamnesis'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'
import { AnamnesisLayout } from './AnamnesisLayout'
import { PatientIdentification } from './PatientIdentification'
import { PrintButton } from './PrintButton'
import { QuestionField } from './QuestionField'
import { useAnamnesisAnswers } from './useAnamnesisAnswers'

/** The number of the section in the URL, 1 when it is not one (AC-17). */
function readSection(value: string | null, last: number) {
  const section = value && /^\d{1,2}$/.test(value) ? Number(value) : 1
  return section >= 1 && section <= last ? section : 1
}

function sectionOf(sections: AnamnesisSection[], question: AnamnesisQuestion) {
  return sections.findIndex((section) => section.questions.includes(question)) + 1
}

interface AnamnesisFormProps {
  patient: Patient
  model: AnamnesisModelId
  anamnesis: Anamnesis
  titleRef: Ref<HTMLHeadingElement>
  onFinished: () => void
  /** After the form, in the same page. */
  children?: ReactNode
}

export function AnamnesisForm({ patient, model, anamnesis, titleRef, onFinished, children }: Readonly<AnamnesisFormProps>) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { sections, title: modelTitle } = ANAMNESIS_MODELS[model]
  const last = sections.length
  const number = readSection(params.get('section'), last)
  const section = sections[number - 1]

  const save = useSaveAnamnesis(patient.id)

  // A new section starts from its title, for the keyboard and the screen reader too
  const title = useRef<HTMLHeadingElement>(null)
  const shown = useRef(number)
  useEffect(() => {
    if (shown.current === number) return
    shown.current = number
    title.current?.focus()
  }, [number])

  const open = (target: number) =>
    setParams((current) => {
      current.set('section', String(target))
      // Kept, it would open the correction as soon as this one is finished
      current.delete('edit')
      return current
    })
  const openQuestion = (question: AnamnesisQuestion) => open(sectionOf(sections, question))

  const { answers, stored, change, errors, formError, attempt, unsaved, submit } = useAnamnesisAnswers(model, anamnesis, (first) => {
    if (!section.questions.includes(first)) openQuestion(first)
  })
  const submitSection = (finish = false) =>
    submit((sent) => validate(anamnesisSaveSchema, { ...sent, finish }), save.mutateAsync)

  const moveTo = async (target: number) => {
    if (!unsaved || (await submitSection())) open(target)
  }
  const saveAndLeave = async () => {
    if (!(await submitSection())) return
    notifySuccess(ANAMNESIS_MESSAGES.saved)
    navigate(`/patients/${patient.id}`)
  }
  const finish = async () => {
    if (await submitSection(true)) onFinished()
  }

  const missing = anamnesisQuestions(model).filter(({ id }) => errors[id] === ANAMNESIS_MESSAGES.required)

  return (
    <AnamnesisLayout
      patient={patient}
      title={modelTitle}
      detail={`Seção ${number} de ${last}.`}
      titleRef={titleRef}
      action={
        <Button type="button" variant="outline" disabled={save.isPending} className="print:hidden" onClick={() => void saveAndLeave()}>
          Salvar e continuar depois
        </Button>
      }
    >
      {/* The first save, even on its way, fixes the model (SPEC-019, AC-3) */}
      {anamnesis.model === null && !save.isPending && (
        <Link to="?model=choose" className="inline-block text-base font-semibold text-link hover:underline print:hidden">
          Trocar modelo
        </Link>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10 print:hidden">
        <SectionPicker
          sections={sections}
          current={number}
          answered={(target) => target.questions.some(({ id }) => stored[id])}
          disabled={save.isPending}
          onOpen={(target) => target !== number && void moveTo(target)}
        />
        <form noValidate onSubmit={(event) => event.preventDefault()} className="min-w-0 space-y-5">
          {formError && <FormAlert key={attempt}>{formError}</FormAlert>}
          {missing.length > 0 && (
            <div key={attempt} role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
              {ANAMNESIS_MESSAGES.missing}
              <ul className="list-disc pl-5">
                {missing.map((question) => (
                  <li key={question.id}>
                    <button type="button" className="text-left underline" onClick={() => openQuestion(question)}>
                      {question.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <h2 ref={title} tabIndex={-1} className="text-xl font-bold tracking-[-0.02em] text-ink focus:outline-none">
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
              {number < last && (
                <Button type="button" onClick={() => void moveTo(number + 1)}>
                  Próxima
                </Button>
              )}
              {number === last && (
                <Button type="button" onClick={() => void finish()}>
                  Finalizar anamnese
                </Button>
              )}
              {anamnesis.status !== 'not_started' && <PrintButton disabled={unsaved} onPrint={() => window.print()} />}
            </div>
          </fieldset>
        </form>
      </div>
      {children}
    </AnamnesisLayout>
  )
}

interface SectionPickerProps {
  sections: AnamnesisSection[]
  current: number
  /** With an answer already saved. */
  answered: (section: AnamnesisSection) => boolean
  disabled: boolean
  onOpen: (section: number) => void
}

/** The way from one section to any other: a list beside the questions or, on the phone, a field above them (SPEC-022, AC-21 and AC-22). */
function SectionPicker({ sections, current, answered, disabled, onOpen }: Readonly<SectionPickerProps>) {
  const field = useId()
  const wide = useWideScreen()
  if (!wide) {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={field}>Ir para a seção</Label>
        <Select
          id={field}
          value={String(current)}
          options={sections.map(({ title }, index) => ({ value: String(index + 1), label: `${index + 1}. ${title}` }))}
          disabled={disabled}
          onChange={(section) => onOpen(Number(section))}
        />
      </div>
    )
  }
  return (
    <nav aria-label="Seções da anamnese">
      <ol className="space-y-1">
        {sections.map((section, index) => {
          const isCurrent = index + 1 === current
          return (
            <li key={section.title}>
              <button
                type="button"
                aria-current={isCurrent ? 'step' : undefined}
                disabled={disabled}
                onClick={() => onOpen(index + 1)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60',
                  isCurrent ? 'bg-primary-soft font-semibold text-link' : 'text-body hover:bg-canvas',
                )}
              >
                <Check className={cn('h-4 w-4 shrink-0 text-link', !answered(section) && 'invisible')} aria-hidden="true" />
                <span className="min-w-0">
                  {section.title}
                  {answered(section) && <span className="sr-only">, com respostas</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
