import { useParams, useSearchParams } from 'react-router-dom'
import { formatDateBr } from '@favo/shared'
import type { ProgressNoteVersion } from '@favo/shared'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useProgressNoteVersionsQuery } from '@/hooks/queries/useProgressNotes'
import { readPage } from '@/lib/page-param'
import { dateAtTime } from '@/pages/schedule/format'
import { NoteCard } from './NoteCard'
import { notesPath } from './notes-path'
import { ProgressNotesLayout } from './ProgressNotesLayout'
import { RecordLoading } from './RecordLoading'

/** `/patients/:id/notes/:noteId/history`: every version of a note, the newest first (SPEC-012). */
export function ProgressNoteHistoryPage() {
  const { id = '', noteId = '' } = useParams()
  const [params] = useSearchParams()
  const patient = usePatientQuery(id)
  const history = useProgressNoteVersionsQuery(id, noteId)

  if (!patient.data || !history.data) return <RecordLoading patientId={id} queries={[patient, history]} />
  return (
    <ProgressNotesLayout patient={patient.data} title="Histórico da evolução" notes={notesPath(id, readPage(params))}>
      {history.data.versions.map((version) => (
        <VersionItem key={version.number} version={version} />
      ))}
    </ProgressNotesLayout>
  )
}

function VersionItem({ version }: Readonly<{ version: ProgressNoteVersion }>) {
  const { number, savedAt, replacedAt, date, time, text, appointmentId } = version
  return (
    <NoteCard title={replacedAt ? `Versão ${number}` : `Versão ${number} (atual)`} text={text} appointmentId={appointmentId}>
      <p className="text-xs text-slate-500">Salva em {dateAtTime(savedAt)}</p>
      <p className="text-slate-600">
        Sessão de {formatDateBr(date)}, {time}
      </p>
    </NoteCard>
  )
}
