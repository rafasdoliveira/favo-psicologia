import { useCallback, useRef } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PROGRESS_NOTE_MESSAGES, saoPauloParts } from '@favo/shared'
import type { ProgressNote, ProgressNoteList } from '@favo/shared'
import { buttonLink, Notice } from '@/components/auth/AuthLayout'
import { Paged } from '@/components/Paged'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useProgressNotesQuery } from '@/hooks/queries/useProgressNotes'
import { useNotice } from '@/hooks/useNotice'
import { pageQuery, readPage } from '@/lib/page-param'
import { cn } from '@/lib/utils'
import { NOTE_LINK } from './NoteCard'
import { NotesSummary, NoteTimeline } from './NoteTimeline'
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
            <>
              <Summary patientId={id} />
              <Paged list={notes.data} onPage={openPage}>
                <NoteTimeline notes={notes.data.notes} actions={(note) => <NoteActions patientId={id} page={page} note={note} />} />
              </Paged>
            </>
          )}
        </>
      )}
    </ProgressNotesLayout>
  )
}

/** The count and the dates of the first and last sessions: the one of the list is only of its page. */
function Summary({ patientId }: Readonly<{ patientId: string }>) {
  const latest = useProgressNotesQuery(patientId, { page: 1, size: 1 })
  const total = latest.data?.total ?? 0
  // A page past the end would answer the last one too, but the total says exactly which page has the oldest
  const oldest = useProgressNotesQuery(patientId, { page: total, size: 1 }, total > 1)
  const sessionDate = (list?: ProgressNoteList) => (list?.notes[0] ? saoPauloParts(list.notes[0].sessionAt).date : undefined)
  if (!latest.data || total === 0) return null
  return <NotesSummary total={total} last={sessionDate(latest.data)} first={total === 1 ? sessionDate(latest.data) : sessionDate(oldest.data)} />
}

function NoteActions({ patientId, page, note }: Readonly<{ patientId: string; page: number; note: ProgressNote }>) {
  const notePath = `/patients/${patientId}/notes/${note.id}`
  return (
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
  )
}
