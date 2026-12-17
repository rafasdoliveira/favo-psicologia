import { Link } from 'react-router-dom'
import { PROGRESS_NOTE_MESSAGES, progressNotesCount, saoPauloParts } from '@favo/shared'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { useProgressNotesQuery } from '@/hooks/queries/useProgressNotes'
import { AnamnesisFirst } from './AnamnesisFirst'
import { SectionFailure } from './SectionFailure'

const LINK = 'font-medium text-primary hover:underline'

/** "Evoluções" in the page of the patient: how many there are, the last one and the way to them (SPEC-011, AC-16). */
export function PatientProgressNotes({ patientId }: Readonly<{ patientId: string }>) {
  const anamnesis = useAnamnesisQuery(patientId)
  const notes = useProgressNotesQuery(patientId, { page: 1, size: 1 })
  return (
    <section aria-labelledby="record-notes" className="space-y-2 rounded-xl border border-line bg-surface p-4">
      <h2 id="record-notes" className="text-sm font-semibold text-ink">
        Evoluções
      </h2>
      <SectionFailure query={notes} />
      {!notes.error && (notes.isPending || anamnesis.isPending) && <p className="text-sm text-muted">Carregando...</p>}
      {/* With the anamnesis not loaded, which its own section says, the form is the one to tell if it is missing */}
      {notes.data && anamnesis.data?.status === 'not_started' && <AnamnesisFirst patientId={patientId} />}
      {notes.data && !anamnesis.isPending && anamnesis.data?.status !== 'not_started' && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-body">
          <p>
            {notes.data.notes.length > 0
              ? progressNotesCount(notes.data.total, saoPauloParts(notes.data.notes[0].sessionAt).date)
              : PROGRESS_NOTE_MESSAGES.none}
          </p>
          <Link to={`/patients/${patientId}/notes`} className={LINK}>
            Ver evoluções
          </Link>
          <Link to={`/patients/${patientId}/notes/new`} className={LINK}>
            Escrever evolução
          </Link>
        </div>
      )}
    </section>
  )
}
