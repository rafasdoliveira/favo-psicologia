import { Link } from 'react-router-dom'
import { formatDateBr, saoPauloParts } from '@favo/shared'
import { cn } from '@/lib/utils'
import { dateAndTime } from '@/pages/schedule/format'
import type { HistoryItem } from './format'

type Mark = 'event' | 'opener' | 'platform'

interface TicketHistoryProps {
  items: HistoryItem[]
  /** Who the ticket waits for, at its end. */
  waiting?: string
  pathOf: (ticketId: string) => string
}

/** What happened in a ticket, the oldest first (SPEC-024, AC-9). */
export function TicketHistory({ items, waiting, pathOf }: Readonly<TicketHistoryProps>) {
  return (
    <ol className="relative space-y-5 before:absolute before:inset-y-2 before:left-[0.4375rem] before:w-px before:bg-line">
      {items.map((item) => (
        <li key={item.key}>
          {item.day && <p className="relative bg-surface pb-4 pt-1 text-sm font-semibold text-muted">{item.day}</p>}
          <Item item={item} pathOf={pathOf} />
        </li>
      ))}
      {waiting && (
        <li className="relative pl-7">
          <Dot mark="event" />
          <p className="break-words text-base text-muted">{waiting}</p>
        </li>
      )}
    </ol>
  )
}

function Item({ item, pathOf }: Readonly<{ item: HistoryItem; pathOf: TicketHistoryProps['pathOf'] }>) {
  if (item.kind === 'message') {
    const { date, time } = saoPauloParts(item.message.sentAt)
    return (
      <div className="relative space-y-1 pl-7">
        <Dot mark={item.message.author === 'platform' ? 'platform' : 'opener'} />
        <p className="flex items-baseline justify-between gap-4">
          <span className="min-w-0 break-words text-base font-bold text-ink">{item.author}</span>
          <time dateTime={item.message.sentAt} className="shrink-0 text-sm text-muted tabular-nums">
            {/* The day is only seen above the first message of it */}
            <span className="sr-only">{formatDateBr(date)}, </span>
            {time}
          </time>
        </p>
        <p className="max-w-[75ch] whitespace-pre-wrap break-words text-base text-body">{item.message.text}</p>
      </div>
    )
  }
  return (
    <div className="relative flex flex-wrap items-baseline justify-between gap-x-4 pl-7">
      <Dot mark="event" />
      <p className="min-w-0 break-words text-base font-semibold text-muted">{item.text}</p>
      {item.kind === 'link' ? (
        <Link to={pathOf(item.ticket.id)} className="text-base font-semibold text-link hover:underline">
          {item.label}
        </Link>
      ) : (
        item.at && (
          <time dateTime={item.at} className="shrink-0 text-sm text-muted tabular-nums">
            {dateAndTime(item.at)}
          </time>
        )
      )}
    </div>
  )
}

const MARKS: Record<Mark, string> = {
  event: 'border-field bg-surface',
  opener: 'border-ink bg-ink',
  platform: 'border-primary bg-primary',
}

function Dot({ mark }: Readonly<{ mark: Mark }>) {
  return <span aria-hidden="true" className={cn('absolute left-0 top-1.5 h-3.5 w-3.5 rounded-full border-2', MARKS[mark])} />
}
