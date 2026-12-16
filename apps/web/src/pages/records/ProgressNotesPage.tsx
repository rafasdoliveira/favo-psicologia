import { useCallback, useRef } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PROGRESS_NOTE_MESSAGES } from '@favo/shared'
import type { ProgressNote } from '@favo/shared'
import { buttonLink, Notice } from '@/components/auth/AuthLayout'
import { Paged } from '@/components/Paged'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useProgressNotesQuery } from '@/hooks/queries/useProgressNotes'
import { useNotice } from '@/hooks/useNotice'
import { cn } from '@/lib/utils'
import { dateAndTime } from '@/pages/schedule/format'
import { ProgressNotesLayout } from './ProgressNotesLayout'
import { RecordLoading } from './RecordLoading'
import { SectionFailure } from './SectionFailure'

const PAGE_SIZE = 20

function readPage(value: string | null) {
  return value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1
}

/** `/patients/:id/notes`: the notes of a patient, the most recent session first (SPEC-011). */
export function ProgressNotesPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const [notice, setNotice] = useNotice()
  const patient = usePatientQuery(id)
  const notes = useProgressNotesQuery(id, { page: readPage(params.get('page')), size: PAGE_SIZE })

  const title = useRef<HTMLHeadingElement>(null)
  const openPage = useCallback(
    (page: number, replace = false) => {
      setNotice(undefined)
      setParams(page > 1 ? { page: String(page) } : {}, { replace })
      // The texts are long: another page is read from its start
      title.current?.focus()
    },
    [setNotice, setParams],
  )

  if (!patient.data) return <RecordLoading patientId={id} queries={[patient]} />
  return (
    <ProgressNotesLayout patient={patient.data} title="Evoluções" titleRef={title}>
      {notice && <Notice>{notice}</Notice>}
      {notes.isPending && <p className="text-sm text-slate-500">Carregando...</p>}
      <SectionFailure query={notes} />
      {notes.data && (
        <>
          <Link to={`/patients/${id}/notes/new`} className={cn(buttonLink, 'w-auto')}>
            Escrever evolução
          </Link>
          {notes.data.total === 0 ? (
            <p className="text-sm text-slate-500">{PROGRESS_NOTE_MESSAGES.none}</p>
          ) : (
            <Paged list={notes.data} onPage={openPage}>
              {notes.data.notes.map((note) => (
                <NoteItem key={note.id} note={note} />
              ))}
            </Paged>
          )}
        </>
      )}
    </ProgressNotesLayout>
  )
}

function NoteItem({ note }: Readonly<{ note: ProgressNote }>) {
  const titleId = `note-${note.id}`
  return (
    <article aria-labelledby={titleId} className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-sm">
      <h2 id={titleId} className="font-semibold text-slate-900">
        {dateAndTime(note.sessionAt)}
      </h2>
      <p className="whitespace-pre-wrap break-words text-slate-700">{note.text}</p>
      {note.appointmentId && (
        <Link to={`/schedule/${note.appointmentId}`} className="inline-block font-medium text-verde hover:underline">
          Ver atendimento
        </Link>
      )}
    </article>
  )
}
