import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatDateBr, saoPauloParts } from '@favo/shared'
import type { ProgressNote } from '@favo/shared'
import { dateAndTime, dateAtTime } from '@/pages/schedule/format'
import { NOTE_LINK } from './NoteCard'

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' })

interface Month {
  key: string
  name: string
  notes: ProgressNote[]
}

/** The notes in the order received, in groups by the month of the session, in Brasília time. */
export function byMonth(notes: ProgressNote[]): Month[] {
  const months: Month[] = []
  for (const note of notes) {
    const key = saoPauloParts(note.sessionAt).date.slice(0, 7)
    const last = months[months.length - 1]
    if (last?.key === key) last.notes.push(note)
    else months.push({ key, name: monthName.format(new Date(`${key}-01T00:00:00Z`)), notes: [note] })
  }
  return months
}

interface SummaryProps {
  total: number
  /** YYYY-MM-DD, in Brasília time; undefined while it loads */
  first?: string
  last?: string
}

/** How many notes there are and since when: dates and a count, never the text. */
export function NotesSummary({ total, first, last }: Readonly<SummaryProps>) {
  const tiles = [
    { label: 'Evoluções', value: String(total) },
    { label: 'Primeira sessão', value: first ? formatDateBr(first) : '…' },
    { label: 'Última sessão', value: last ? formatDateBr(last) : '…' },
  ]
  return (
    <ul aria-label="Resumo das evoluções" className="grid grid-cols-3 gap-2 sm:gap-3">
      {tiles.map((tile) => (
        <li key={tile.label} className="flex min-w-0 flex-col justify-between gap-1 rounded-xl border border-line bg-surface px-3 py-2 sm:px-4 sm:py-3">
          <p className="text-xs text-muted">{tile.label}</p>
          <p className="text-sm font-semibold text-ink sm:text-lg">{tile.value}</p>
        </li>
      ))}
    </ul>
  )
}

interface TimelineProps {
  notes: ProgressNote[]
  /** The links of each note: "Corrigir", "Ver histórico" */
  actions: (note: ProgressNote) => ReactNode
}

/** The notes on a vertical line, by month; on the phone the line is on the left and the date above the text. */
export function NoteTimeline({ notes, actions }: Readonly<TimelineProps>) {
  return (
    <div className="space-y-6">
      {byMonth(notes).map((month) => (
        <MonthGroup key={month.key} month={month} actions={actions} />
      ))}
    </div>
  )
}

function MonthGroup({ month, actions }: Readonly<{ month: Month; actions: TimelineProps['actions'] }>) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-sm font-semibold text-ink first-letter:uppercase">
        {month.name}
      </h2>
      <ol className="relative space-y-4 before:absolute before:inset-y-2 before:left-[0.4375rem] before:w-px before:bg-line md:before:left-[10.4375rem]">
        {month.notes.map((note) => (
          <li key={note.id}>
            <TimelineNote note={note} actions={actions(note)} />
          </li>
        ))}
      </ol>
    </section>
  )
}

function TimelineNote({ note, actions }: Readonly<{ note: ProgressNote; actions: ReactNode }>) {
  const titleId = useId()
  const { date } = saoPauloParts(note.sessionAt)
  return (
    <article aria-labelledby={titleId} className="relative grid gap-2 pl-7 md:grid-cols-[9rem_minmax(0,1fr)] md:gap-6 md:pl-0">
      <span
        aria-hidden="true"
        className="absolute left-0 top-1.5 h-3.5 w-3.5 rounded-full border-2 border-primary bg-surface md:left-[10rem]"
      />
      <div className="md:pt-0.5 md:text-right">
        <h3 id={titleId} className="text-sm font-semibold text-ink">
          {dateAndTime(note.sessionAt)}
        </h3>
        <p className="text-xs text-muted first-letter:uppercase">{weekday.format(new Date(`${date}T00:00:00Z`))}</p>
      </div>
      <div className="space-y-2 rounded-xl border border-line bg-surface p-4 text-sm md:ml-6">
        {note.correctedAt && <p className="text-xs text-muted">Corrigida em {dateAtTime(note.correctedAt)}</p>}
        <p className="max-w-[75ch] whitespace-pre-wrap break-words text-base text-body">{note.text}</p>
        <div className="flex flex-wrap gap-4">
          {note.appointmentId && (
            <Link to={`/schedule/${note.appointmentId}`} className={NOTE_LINK}>
              Ver atendimento
            </Link>
          )}
          {actions}
        </div>
      </div>
    </article>
  )
}
