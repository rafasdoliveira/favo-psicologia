import { useRef } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PROGRESS_NOTE_MESSAGES, saoPauloParts } from '@favo/shared'
import type { ProgressNote, ProgressNoteList } from '@favo/shared'
import { dismissNotices } from '@/components/ui/sonner'
import { Paged } from '@/components/Paged'
import { useProgressNotePagesQuery, useProgressNotesQuery } from '@/hooks/queries/useProgressNotes'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { useKeepFocus } from '@/hooks/useKeepFocus'
import { useListPosition } from '@/hooks/useListPosition'
import { positionQuery, type ListPosition } from '@/lib/page-param'
import { AnamnesisFirst } from './AnamnesisFirst'
import { NOTE_LINK } from './NoteCard'
import { NoteList, NotesSummary } from './NoteList'
import { SectionFailure } from './SectionFailure'

/** `/patients/:id/notes`: the tab with the notes, the most recent session first (SPEC-011, SPEC-022). */
export function ProgressNotesPage() {
  const { id = '' } = useParams()
  const title = useRef<HTMLHeadingElement>(null)
  const { position, openPage, openSize } = useListPosition((change) => {
    dismissNotices()
    // The texts are long: another page is read from its start
    if (!change.size) title.current?.focus()
  })
  const notes = useProgressNotePagesQuery(id, position)

  useKeepFocus({ loaded: notes.data !== undefined, failed: notes.isError }, title)

  return (
    <div className="space-y-6">
      <h2 ref={title} tabIndex={-1} className="sr-only">
        Evoluções
      </h2>
      {notes.isPending && <p className="text-sm text-muted">Carregando...</p>}
      <SectionFailure query={notes} onRetry={() => !notes.data && title.current?.focus()} />
      {notes.data?.total === 0 && <None patientId={id} />}
      {notes.data && notes.data.total > 0 && (
        <>
          <Summary patientId={id} />
          <Paged list={notes.data} position={position} loading={notes.isPlaceholderData} onPage={openPage} onSize={openSize}>
            <NoteList notes={notes.data.notes} actions={(note) => <NoteActions patientId={id} position={position} note={note} />} />
          </Paged>
        </>
      )}
    </div>
  )
}

/** Without an anamnesis, which comes first, that is what she has to do; until it is known, neither is said. */
function None({ patientId }: Readonly<{ patientId: string }>) {
  const anamnesis = useAnamnesisQuery(patientId)
  if (anamnesis.isPending) return <p className="text-sm text-muted">Carregando...</p>
  if (anamnesis.data?.status === 'not_started') return <AnamnesisFirst patientId={patientId} />
  return <p className="text-base text-muted">{PROGRESS_NOTE_MESSAGES.none}</p>
}

/** The count and the dates of the first and last sessions: the one of the list is only of its page. */
function Summary({ patientId }: Readonly<{ patientId: string }>) {
  const latest = useProgressNotesQuery(patientId, { page: 1, size: 1 })
  const total = latest.data?.total ?? 0
  // A page past the end would answer the last one too, but the total says exactly which page has the oldest
  const oldest = useProgressNotesQuery(patientId, { page: total, size: 1 }, total > 1)
  const sessionDate = (list?: ProgressNoteList) => (list?.notes[0] ? saoPauloParts(list.notes[0].sessionAt).date : undefined)
  const failed = [latest, oldest].find((query) => query.isError && !query.data)
  if (failed) return <SectionFailure query={failed} />
  if (!latest.data || total === 0) return null
  return <NotesSummary total={total} last={sessionDate(latest.data)} first={total === 1 ? sessionDate(latest.data) : sessionDate(oldest.data)} />
}

function NoteActions({ patientId, position, note }: Readonly<{ patientId: string; position: ListPosition; note: ProgressNote }>) {
  const notePath = `/patients/${patientId}/notes/${note.id}`
  return (
    <>
      <Link to={`${notePath}/edit${positionQuery(position)}`} className={NOTE_LINK}>
        Corrigir
      </Link>
      {note.correctedAt && (
        <Link to={`${notePath}/history${positionQuery(position)}`} className={NOTE_LINK}>
          Ver histórico
        </Link>
      )}
    </>
  )
}
