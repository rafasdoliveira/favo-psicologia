import { Link } from 'react-router-dom'
import { PROGRESS_NOTE_MESSAGES } from '@favo/shared'

/** In place of writing a note for a patient without an anamnesis (SPEC-011, AC-6). */
export function AnamnesisFirst({ patientId }: Readonly<{ patientId: string }>) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-base text-body">
      <p>{PROGRESS_NOTE_MESSAGES.anamnesisFirst}</p>
      <Link to={`/patients/${patientId}/anamnesis?model=choose`} className="font-medium text-link hover:underline">
        Preencher anamnese
      </Link>
    </div>
  )
}
