import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { isBlockedDay, saoPauloParts, todayInSaoPaulo } from '@favo/shared'
import type { AppointmentSummary, ScheduleBlock } from '@favo/shared'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { cn } from '@/lib/utils'
import { BlockInDay } from './BlockDetails'
import { dayLabel } from './format'
import { columnTitle, freeTimes, hoursOf, type Lane, lanesOf, minutesOf, type Span, spanOf, timeOf } from './grid'
import { dayText, nextOf, sessionName, type SessionState, stateOf, weekText } from './session-state'

/** The week and the day on the computer, and the day on the phone (SPEC-023, AC-1, AC-5 and AC-8). */
export type GridLayout = 'week' | 'day' | 'phone'

const HOUR_PX = { week: 56, day: 56, phone: 48 }
/** The names of the days are above the columns of the week; the other two have it in the title of the page. */
const TITLE_PX = { week: 56, day: 0, phone: 0 }
/** A block of whole days is above the hours: in a column, its period takes two lines. */
const WHOLE_DAY_PX = { week: 68, day: 44, phone: 44 }
/** Room for half of the first hour written beside its line. */
const TOP_PX = 10
/** The link in it, without the pixel around, is still 24 px tall. */
const LOWEST_PX = 26
/** From here up the name and the time fit one above the other. */
const TWO_LINES_PX = 35
/** The hour written beside a line closer to now than this would be under the one of now. */
const HIDDEN_BY_NOW_PX = 22

const STATE_STYLES: Record<SessionState, string> = {
  'note-missing': 'bg-warning-soft text-warning',
  done: 'bg-subtle text-muted',
  missed: 'bg-subtle text-muted',
  next: 'bg-brand text-brand-on',
  scheduled: 'bg-scheduled text-ink',
  cancelled: 'border border-line bg-surface text-muted',
}

const isWholeDay = (block: ScheduleBlock) => block.startTime === null || block.endTime === null

const spanOfBlock = ({ id, startTime, endTime }: ScheduleBlock): Span => ({ id, start: minutesOf(startTime ?? '00:00'), end: minutesOf(endTime ?? '24:00') })

interface ScheduleGridProps {
  layout: GridLayout
  days: string[]
  appointments: AppointmentSummary[]
  blocks: ScheduleBlock[]
  now: Date
  /** The time between two sessions is offered; with a filter, the ones of the others are not on the screen (AC-7). */
  offersFreeTime: boolean
}

/** The days in columns and the hours in lines, where each session is as tall as it lasts (SPEC-023). */
export function ScheduleGrid({ layout, days, appointments, blocks, now, offersFreeTime }: Readonly<ScheduleGridProps>) {
  const today = todayInSaoPaulo(now)
  const nextId = nextOf(appointments, now)
  const byDay = days.map((date) => {
    const blocked = blocks.filter((block) => isBlockedDay(block, date))
    return {
      date,
      sessions: appointments.filter(({ start }) => saoPauloParts(start).date === date),
      wholeDay: blocked.filter(isWholeDay),
      timed: blocked.filter((block) => !isWholeDay(block)),
    }
  })
  const { first, last } = hoursOf(byDay.flatMap(({ sessions, timed }) => [...sessions.map(spanOf), ...timed.map(spanOfBlock)]))
  const hourPx = HOUR_PX[layout]
  const scale: Scale = { top: (minutes) => ((minutes - first * 60) / 60) * hourPx, height: (last - first) * hourPx, hourPx }
  const wholeDayPx = Math.max(...byDay.map(({ wholeDay }) => wholeDay.length)) * WHOLE_DAY_PX[layout]
  const above = TITLE_PX[layout] + wholeDayPx + TOP_PX

  const nowMinutes = minutesOf(saoPauloParts(now).time)
  const nowInGrid = days.includes(today) && nowMinutes >= first * 60 && nowMinutes <= last * 60
  const nowInAxis = nowInGrid && layout !== 'week'
  const hours = Array.from({ length: last - first + 1 }, (_, index) => (first + index) * 60)

  return (
    <div className="flex">
      <div aria-hidden="true" className="relative w-14 shrink-0 text-xs text-muted" style={{ height: above + scale.height + TOP_PX }}>
        {hours
          .filter((hour) => !nowInAxis || Math.abs(scale.top(hour) - scale.top(nowMinutes)) > HIDDEN_BY_NOW_PX)
          .map((hour) => (
            <span key={hour} className="absolute left-0 -translate-y-1/2 tabular-nums" style={{ top: above + scale.top(hour) }}>
              {timeOf(hour)}
            </span>
          ))}
        {nowInAxis && (
          <span className="absolute left-0 z-20 -translate-y-1/2 rounded-md bg-primary px-2 py-0.5 font-semibold tabular-nums text-white" style={{ top: above + scale.top(nowMinutes) }}>
            {timeOf(nowMinutes)}
          </span>
        )}
      </div>
      <div className={cn('relative grid min-w-0 flex-1', layout === 'week' ? 'grid-cols-7' : 'grid-cols-1')}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1]">
          {hours.map((hour) => (
            <div key={hour} className="absolute inset-x-0 border-t border-line" style={{ top: above + scale.top(hour) }} />
          ))}
        </div>
        {byDay.map((day) => (
          <Day
            key={day.date}
            {...day}
            layout={layout}
            today={today}
            scale={scale}
            wholeDayPx={wholeDayPx}
            now={now}
            nextId={nextId}
            nowAt={nowInGrid && day.date === today ? scale.top(nowMinutes) : null}
            freeFrom={offersFreeTime && layout === 'day' && day.date >= today ? (day.date === today ? nowMinutes : 0) : null}
          />
        ))}
      </div>
    </div>
  )
}

interface Scale {
  /** Where a time of the day is, in pixels from the first hour. */
  top: (minutes: number) => number
  height: number
  hourPx: number
}

interface DayProps {
  date: string
  sessions: AppointmentSummary[]
  wholeDay: ScheduleBlock[]
  timed: ScheduleBlock[]
  layout: GridLayout
  today: string
  scale: Scale
  wholeDayPx: number
  now: Date
  nextId: string | undefined
  /** Null on another day and out of the hours of the grid. */
  nowAt: number | null
  /** From which minute on the free time is offered; null when it is not. */
  freeFrom: number | null
}

function Day({ date, sessions, wholeDay, timed, layout, today, scale, wholeDayPx, now, nextId, nowAt, freeFrom }: Readonly<DayProps>) {
  const label = dayLabel(date)
  const title = useRef<HTMLHeadingElement>(null)
  // The block that opened the window leaves with it, and the focus would be lost. The window holds the focus until it
  // is gone, which may be after the list loads again
  const [unblocked, setUnblocked] = useState(false)
  useEffect(() => {
    if (!unblocked) return
    title.current?.focus()
    if (document.activeElement === title.current) setUnblocked(false)
  }, [unblocked, wholeDay.length, timed.length])

  const spans = [...sessions.map(spanOf), ...timed.map(spanOfBlock)]
  const lanes = lanesOf(spans, (LOWEST_PX / scale.hourPx) * 60)
  const place = ({ id, start, end }: Span) => {
    const { lane, lanes: count } = lanes.get(id) as Lane
    const height = Math.max(((end - start) / 60) * scale.hourPx, LOWEST_PX)
    return { height, alone: count === 1, style: { top: scale.top(start), height, left: `${(lane / count) * 100}%`, width: `${100 / count}%` } }
  }
  const items = [
    ...sessions.map((session) => {
      const span = spanOf(session)
      const { height, alone, style } = place(span)
      const twoLines = layout === 'week' || !alone
      return { id: session.id, start: span.start, style, content: <SessionInGrid session={session} state={stateOf(session, now, nextId)} layout={layout} height={height} twoLines={twoLines} /> }
    }),
    ...timed.map((block) => {
      const span = spanOfBlock(block)
      return { id: block.id, start: span.start, style: place(span).style, content: <BlockInDay block={block} onRemoved={() => setUnblocked(true)} /> }
    }),
    ...(freeFrom === null || wholeDay.length > 0 ? [] : freeTimes(spans, freeFrom)).map(({ start, end }) => {
      // A short session is drawn taller than it lasts, and the free time after it does not cover it
      const top = Math.max(scale.top(start), ...spans.filter((span) => span.start < start).map((span) => scale.top(span.start) + place(span).height))
      return {
        id: `free-${start}`,
        start,
        style: { top, height: scale.top(end) - top, left: 0, width: '100%' } satisfies CSSProperties,
        content: <FreeTime date={date} start={start} end={end} />,
      }
    }),
  ].sort((a, b) => a.start - b.start)

  const isToday = date === today
  return (
    <section aria-label={label} className={cn('min-w-0', layout === 'week' && 'rounded-xl', layout === 'week' && isToday && 'bg-canvas')}>
      <h2 ref={title} tabIndex={-1} className="flex items-center justify-center text-sm font-semibold text-ink focus:outline-none" style={{ height: TITLE_PX[layout] }}>
        <span className="sr-only">{label}</span>
        {layout === 'week' && (
          <span aria-hidden="true" className={cn('whitespace-nowrap', isToday && 'rounded-lg bg-primary px-2.5 py-1.5 text-white')}>
            {columnTitle(date, today)}
          </span>
        )}
      </h2>
      <ul className="relative z-[2]" style={{ height: wholeDayPx + TOP_PX + scale.height }}>
        {/* Before the sessions, or it would strike the name of the one going on through */}
        {nowAt !== null && <li aria-hidden="true" className="pointer-events-none absolute inset-x-0 h-0.5 -translate-y-1/2 bg-primary" style={{ top: nowAt + wholeDayPx + TOP_PX }} />}
        {wholeDay.map((block, index) => (
          <li key={block.id} className="absolute inset-x-0 px-0.5 pb-1" style={{ top: (index * wholeDayPx) / Math.max(wholeDay.length, 1), height: wholeDayPx / Math.max(wholeDay.length, 1) }}>
            <BlockInDay block={block} onRemoved={() => setUnblocked(true)} />
          </li>
        ))}
        {items.map(({ id, style, content }) => (
          <li key={id} className="absolute p-px" style={{ ...style, top: style.top + wholeDayPx + TOP_PX }}>
            {content}
          </li>
        ))}
      </ul>
    </section>
  )
}

interface SessionInGridProps {
  session: AppointmentSummary
  state: SessionState
  layout: GridLayout
  height: number
  /** The name above, and the rest below while it fits. */
  twoLines: boolean
}

function SessionInGrid({ session, state, layout, height, twoLines }: Readonly<SessionInGridProps>) {
  // In the day, side by side, there is no column of times
  const text = layout === 'week' ? weekText(session, state) : `${twoLines && layout === 'day' ? `${saoPauloParts(session.start).time}, ` : ''}${dayText(session, state)}`
  const struck = state === 'cancelled' && 'line-through'
  // Too low for two lines: the state goes beside the name, never only in the color
  const low = twoLines && height < TWO_LINES_PX
  return (
    <Link
      to={`/schedule/${session.id}`}
      aria-label={sessionName(session, state)}
      className={cn(
        'flex h-full min-w-0 overflow-hidden rounded-md px-2 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
        twoLines && 'text-xs leading-4',
        twoLines && (low ? 'items-center gap-1.5' : 'flex-col justify-center'),
        !twoLines && 'items-center gap-3 text-sm lg:px-4',
        STATE_STYLES[state],
      )}
    >
      {!twoLines && layout === 'day' && <span className="shrink-0 tabular-nums">{saoPauloParts(session.start).time}</span>}
      <span className={cn('min-w-0 truncate font-semibold', !twoLines && 'flex-1', struck)}>{session.patientName}</span>
      <span className={cn('truncate', low && 'max-w-[65%] shrink-0', !twoLines && 'shrink-0 font-medium')}>{text}</span>
    </Link>
  )
}

function FreeTime({ date, start, end }: Readonly<{ date: string; start: number; end: number }>) {
  const schedule = useDrawerLink(`/schedule/new?date=${date}&time=${timeOf(start)}`)
  return (
    <div className="flex h-full flex-wrap content-center items-center justify-center gap-x-2 rounded-lg border border-dashed border-field text-sm text-body">
      <span>
        Livre das {timeOf(start)} às {timeOf(end)}.
      </span>
      <Link {...schedule} className="font-semibold text-link hover:underline">
        Agendar aqui
      </Link>
    </div>
  )
}
