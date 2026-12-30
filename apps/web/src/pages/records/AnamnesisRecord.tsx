import { ANAMNESIS_MESSAGES, ANAMNESIS_MODELS, formatDateBr, formatPhone, YES_NO_LABELS } from '@favo/shared'
import type { AnamnesisAnswers, AnamnesisModelId, AnamnesisPsychologist, AnamnesisQuestion, Patient } from '@favo/shared'
import { cn } from '@/lib/utils'
import { PatientIdentification } from './PatientIdentification'

function answerText({ kind }: AnamnesisQuestion, answer: string) {
  if (kind === 'yesNo') return YES_NO_LABELS[answer]
  if (kind === 'date') return formatDateBr(answer)
  return kind === 'phone' ? formatPhone(answer) : answer
}

interface AnamnesisRecordProps {
  patient: Patient
  model: AnamnesisModelId
  content: { answers: AnamnesisAnswers; psychologist: AnamnesisPsychologist | null }
  status: string
}

/** The answers to read, on the screen (SPEC-009, AC-10) and on paper (SPEC-010, AC-14). */
export function AnamnesisRecord({ patient, model, content, status }: Readonly<AnamnesisRecordProps>) {
  const { answers, psychologist } = content
  return (
    <div className="space-y-5">
      <p className="break-words text-base text-muted print:text-sm">
        {status}
        {psychologist && ` Preenchida por ${psychologist.name} · CRP ${psychologist.crp}`}
      </p>
      <PatientIdentification patient={patient} />
      {ANAMNESIS_MODELS[model].sections.map((section) => (
        <section key={section.title} aria-label={section.title} className="space-y-4 border-t border-line pt-5 print:border-0 print:pt-0">
          <h3 className="text-lg font-bold text-ink print:break-after-avoid">{section.title}</h3>
          <dl className="grid gap-x-8 gap-y-3 text-sm lg:grid-cols-2 print:block print:space-y-3">
            {section.questions.map((question) => {
              const answer = answers[question.id]
              return (
                <div key={question.id}>
                  <dt className="text-sm text-muted print:break-after-avoid">{question.label}</dt>
                  <dd className={cn('max-w-[75ch] whitespace-pre-wrap break-words text-base print:max-w-none print:text-sm', answer ? 'text-ink' : 'text-muted')}>
                    {answer ? answerText(question, answer) : ANAMNESIS_MESSAGES.noAnswer}
                  </dd>
                </div>
              )
            })}
          </dl>
        </section>
      ))}
    </div>
  )
}
