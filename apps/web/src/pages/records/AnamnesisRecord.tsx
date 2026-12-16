import { ANAMNESIS_MESSAGES, ANAMNESIS_SECTIONS, formatDateBr, formatPhone, saoPauloParts, YES_NO_LABELS } from '@favo/shared'
import type { Anamnesis, AnamnesisQuestion, Patient } from '@favo/shared'
import { cn } from '@/lib/utils'
import { PatientIdentification } from './PatientIdentification'

function answerText({ kind }: AnamnesisQuestion, answer: string) {
  if (kind === 'yesNo') return YES_NO_LABELS[answer]
  if (kind === 'date') return formatDateBr(answer)
  return kind === 'phone' ? formatPhone(answer) : answer
}

/** A finished anamnesis, to read (SPEC-009, AC-10). */
export function AnamnesisRecord({ patient, anamnesis }: Readonly<{ patient: Patient; anamnesis: Anamnesis }>) {
  return (
    <div className="space-y-5">
      {anamnesis.finishedAt && (
        <p className="text-sm text-slate-600">Finalizada em {formatDateBr(saoPauloParts(anamnesis.finishedAt).date)}</p>
      )}
      <PatientIdentification patient={patient} />
      {ANAMNESIS_SECTIONS.map((section) => (
        <section key={section.title} aria-label={section.title} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">{section.title}</h2>
          <dl className="space-y-3 text-sm">
            {section.questions.map((question) => {
              const answer = anamnesis.answers[question.id]
              return (
                <div key={question.id}>
                  <dt className="text-xs text-slate-500">{question.label}</dt>
                  <dd className={cn('whitespace-pre-wrap break-words', answer ? 'text-slate-900' : 'text-slate-500')}>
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
