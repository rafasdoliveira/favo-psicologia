import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatDateBr, monthsOfCare, saoPauloParts } from '@favo/shared'
import type { ProgressNote } from '@favo/shared'
import { nowInSaoPaulo } from '@/lib/now'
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

const weekdayOf = (date: string) => weekday.format(new Date(`${date}T00:00:00Z`))

/** How many notes there are and since when: dates and a count, never the text. */
export function NotesSummary({ total, first, last }: Readonly<SummaryProps>) {
  const today = nowInSaoPaulo().date
  const dayTile = (label: string, date?: string) => ({
    label,
    value: date ? formatDateBr(date) : '…',
    detail: date && (date === today ? 'hoje' : weekdayOf(date)),
  })
  const tiles = [
    { label: 'Evoluções', value: total.toLocaleString('pt-BR'), detail: first && last && monthsOfCare(first, last) },
    dayTile('Primeira sessão', first),
    dayTile('Última sessão', last),
  ]
  return (
    <ul aria-label="Resumo das evoluções" className="grid gap-x-8 gap-y-3 rounded-xl bg-canvas p-5 sm:grid-cols-3">
      {tiles.map((tile) => (
        <li key={tile.label} className="grid min-w-0 grid-cols-2 items-baseline gap-x-4 sm:block">
          <p className="text-base text-body">{tile.label}</p>
          <p className="text-right text-xl font-bold tabular-nums tracking-[-0.02em] text-ink sm:text-left sm:text-2xl">{tile.value}</p>
          {tile.detail && <p className="col-start-2 text-right text-sm text-muted sm:text-left">{tile.detail}</p>}
        </li>
      ))}
    </ul>
  )
}

interface NoteListProps {
  notes: ProgressNote[]
  /** The links of each note: "Corrigir", "Ver histórico" */
  actions: (note: ProgressNote) => ReactNode
}

/** The notes with the whole text, by month, the date beside it or, on the phone, above it. */
export function NoteList({ notes, actions }: Readonly<NoteListProps>) {
  return (
    <div className="space-y-8">
      {byMonth(notes).map((month) => (
        <MonthGroup key={month.key} month={month} actions={actions} />
      ))}
    </div>
  )
}

function MonthGroup({ month, actions }: Readonly<{ month: Month; actions: NoteListProps['actions'] }>) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="border-b border-line pb-3 text-lg font-bold text-ink first-letter:uppercase">
        {month.name}
      </h3>
      <ol className="divide-y divide-line border-b border-line">
        {month.notes.map((note) => (
          <li key={note.id}>
            <NoteRow note={note} actions={actions(note)} />
          </li>
        ))}
      </ol>
    </section>
  )
}

function NoteRow({ note, actions }: Readonly<{ note: ProgressNote; actions: ReactNode }>) {
  const titleId = useId()
  return (
    <article aria-labelledby={titleId} className="grid gap-2 py-5 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <h4 id={titleId} className="text-base font-semibold text-ink">
          {dateAndTime(note.sessionAt)}
        </h4>
        <p className="text-sm text-muted first-letter:uppercase">{weekdayOf(saoPauloParts(note.sessionAt).date)}</p>
      </div>
      <div className="min-w-0 space-y-2">
        {note.correctedAt && <p className="text-sm text-muted">Corrigida em {dateAtTime(note.correctedAt)}</p>}
        <p className="max-w-[75ch] whitespace-pre-wrap break-words text-base text-body">{note.text}</p>
        <div className="flex flex-wrap gap-4 text-base">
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
