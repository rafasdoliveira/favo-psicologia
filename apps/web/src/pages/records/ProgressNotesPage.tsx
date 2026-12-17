import { useCallback, useRef } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PROGRESS_NOTE_MESSAGES } from '@favo/shared'
import type { ProgressNote } from '@favo/shared'
import { buttonLink, Notice } from '@/components/auth/AuthLayout'
import { Paged } from '@/components/Paged'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useProgressNotesQuery } from '@/hooks/queries/useProgressNotes'
import { useNotice } from '@/hooks/useNotice'
import { pageQuery, readPage } from '@/lib/page-param'
import { cn } from '@/lib/utils'
import { dateAndTime, dateAtTime } from '@/pages/schedule/format'
import { NOTE_GRID, NOTE_LINK, NoteCard } from './NoteCard'
import { ProgressNotesLayout } from './ProgressNotesLayout'
import { RecordLoading } from './RecordLoading'
import { SectionFailure } from './SectionFailure'

const PAGE_SIZE = 20

/** `/patients/:id/notes`: the notes of a patient, the most recent session first (SPEC-011). */
export function ProgressNotesPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const page = readPage(params)
  const [notice, setNotice] = useNotice()
  const patient = usePatientQuery(id)
  const notes = useProgressNotesQuery(id, { page, size: PAGE_SIZE })

  const title = useRef<HTMLHeadingElement>(null)
  const openPage = useCallback(
    (next: number, replace = false) => {
      setNotice(undefined)
      setParams(pageQuery(next), { replace })
      // The texts are long: another page is read from its start
      title.current?.focus()
    },
    [setNotice, setParams],
  )

  if (!patient.data) return <RecordLoading patientId={id} queries={[patient]} />
  return (
    <ProgressNotesLayout patient={patient.data} title="Evoluções" titleRef={title}>
      {notice && <Notice>{notice}</Notice>}
      {notes.isPending && <p className="text-sm text-muted">Carregando...</p>}
      <SectionFailure query={notes} />
      {notes.data && (
        <>
          <Link to={`/patients/${id}/notes/new`} className={cn(buttonLink, 'w-auto')}>
            Escrever evolução
          </Link>
          {notes.data.total === 0 ? (
            <p className="text-sm text-muted">{PROGRESS_NOTE_MESSAGES.none}</p>
          ) : (
            <Paged list={notes.data} onPage={openPage}>
              <div className={NOTE_GRID}>
                {notes.data.notes.map((note) => (
                  <NoteItem key={note.id} patientId={id} page={page} note={note} />
                ))}
              </div>
            </Paged>
          )}
        </>
      )}
    </ProgressNotesLayout>
  )
}

function NoteItem({ patientId, page, note }: Readonly<{ patientId: string; page: number; note: ProgressNote }>) {
  const notePath = `/patients/${patientId}/notes/${note.id}`
  return (
    <NoteCard
      title={dateAndTime(note.sessionAt)}
      text={note.text}
      appointmentId={note.appointmentId}
      actions={
        <>
          <Link to={`${notePath}/edit${pageQuery(page)}`} className={NOTE_LINK}>
            Corrigir
          </Link>
          {note.correctedAt && (
            <Link to={`${notePath}/history${pageQuery(page)}`} className={NOTE_LINK}>
              Ver histórico
            </Link>
          )}
        </>
      }
    >
      {note.correctedAt && <p className="text-xs text-muted">Corrigida em {dateAtTime(note.correctedAt)}</p>}
    </NoteCard>
  )
}
