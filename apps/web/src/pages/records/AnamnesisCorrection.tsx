import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ANAMNESIS_MODELS, anamnesisCorrectionSchema, AUTH_MESSAGES, validate } from '@favo/shared'
import type { Anamnesis, AnamnesisModelId } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button, buttonStyles } from '@/components/ui/index'
import { useCorrectAnamnesis } from '@/hooks/mutations/useSaveAnamnesis'
import { QuestionField } from './QuestionField'
import { useAnamnesisAnswers } from './useAnamnesisAnswers'

interface AnamnesisCorrectionProps {
  patientId: string
  model: AnamnesisModelId
  anamnesis: Anamnesis
  onCorrected: () => void
}

/** Every answer of a finished anamnesis in one page, saved at once as the next version (SPEC-010, AC-1). */
export function AnamnesisCorrection({ patientId, model, anamnesis, onCorrected }: Readonly<AnamnesisCorrectionProps>) {
  const correct = useCorrectAnamnesis(patientId)
  const form = useRef<HTMLFormElement>(null)
  const [refusals, setRefusals] = useState(0)
  const { answers, change, errors, formError, attempt, submit } = useAnamnesisAnswers(model, anamnesis, () => setRefusals((count) => count + 1))

  // The page is long: the first answer refused may be far from the button
  useEffect(() => {
    if (refusals > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [refusals])

  const save = async () => {
    if (await submit((sent) => validate(anamnesisCorrectionSchema, sent), correct.mutateAsync)) onCorrected()
  }

  const alert = formError || (Object.keys(errors).length > 0 && AUTH_MESSAGES.invalidData)
  return (
    <form ref={form} noValidate onSubmit={(event) => event.preventDefault()} className="space-y-5 print:hidden">
      {ANAMNESIS_MODELS[model].sections.map((section) => (
        <fieldset
          key={section.title}
          disabled={correct.isPending}
          className="min-w-0 space-y-5 border-t border-line pt-5"
        >
          <legend className="float-left mb-5 w-full text-lg font-bold text-ink">{section.title}</legend>
          <div className="clear-both grid items-start gap-x-8 gap-y-5 lg:grid-cols-2">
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
        </fieldset>
      ))}
      {alert && <FormAlert key={attempt}>{alert}</FormAlert>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="button" disabled={correct.isPending} onClick={() => void save()}>
          Salvar correção
        </Button>
        {correct.isPending ? (
          // The version being sent cannot be taken back
          <Button type="button" variant="outline" disabled>
            Cancelar
          </Button>
        ) : (
          <Link to={`/patients/${patientId}/anamnesis`} className={buttonStyles({ variant: 'outline' })}>
            Cancelar
          </Link>
        )}
      </div>
    </form>
  )
}
