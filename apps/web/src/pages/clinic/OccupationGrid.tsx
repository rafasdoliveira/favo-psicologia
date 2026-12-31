import { Link } from 'react-router-dom'
import { periodText, RENTAL_MESSAGES, renterText, roomTitle, saoPauloParts } from '@favo/shared'
import type { RentalSummary, Room } from '@favo/shared'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { cn } from '@/lib/utils'
import { hoursOf, type Lane, lanesOf, minutesOf, type Span, timeOf } from '@/pages/schedule/grid'

const HOUR_PX = 48
const TITLE_PX = 48
/** Room for half of the first hour written beside its line. */
const TOP_PX = 10
/** The link in it, without the pixel around, is still 24 px tall. */
const LOWEST_PX = 26
/** From an hour up the name and the time fit one above the other. */
const TWO_LINES_PX = 48
/** The shift of the evening ends at it. */
const LAST_HOUR = 22

const spanOf = ({ id, start, end }: RentalSummary): Span => ({ id, start: minutesOf(saoPauloParts(start).time), end: minutesOf(saoPauloParts(end).time) })

function styleOf({ renterName, situation }: RentalSummary) {
  if (renterName === null) return 'bg-subtle text-body'
  return situation === 'due' ? 'bg-warning-soft text-warning' : 'bg-scheduled text-ink'
}

/** The rooms in columns and the hours in lines, where each rental is as tall as it lasts (SPEC-034, AC-1). */
export function OccupationGrid({ rooms, rentals }: Readonly<{ rooms: Room[]; rentals: RentalSummary[] }>) {
  const { first, last } = hoursOf(rentals.map(spanOf), LAST_HOUR)
  const height = (last - first) * HOUR_PX
  const top = (minutes: number) => ((minutes - first * 60) / 60) * HOUR_PX + TOP_PX
  const hours = Array.from({ length: last - first + 1 }, (_, index) => (first + index) * 60)
  return (
    // With more rooms than fit, only the grid scrolls sideways (AC-38)
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- without a rental in it, there is nothing else to scroll it with the keyboard
    <section aria-label="Ocupação das salas" tabIndex={0} className="relative scroll-pl-14 overflow-x-auto rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <div className="flex w-max min-w-full">
        <div aria-hidden="true" className="sticky left-0 z-10 w-14 shrink-0 bg-surface text-xs text-muted" style={{ height: TITLE_PX + height + 2 * TOP_PX }}>
          {hours.map((hour) => (
            <span key={hour} className="absolute left-0 -translate-y-1/2 tabular-nums" style={{ top: TITLE_PX + top(hour) }}>
              {timeOf(hour)}
            </span>
          ))}
        </div>
        <div className="relative flex flex-1">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            {hours.map((hour) => (
              <div key={hour} className="absolute inset-x-0 border-t border-line" style={{ top: TITLE_PX + top(hour) }} />
            ))}
          </div>
          {rooms.map((room) => (
            <RoomColumn key={room.id} room={room} rentals={rentals.filter(({ roomId }) => roomId === room.id)} top={top} height={height} />
          ))}
        </div>
      </div>
    </section>
  )
}

interface RoomColumnProps {
  room: Room
  rentals: RentalSummary[]
  /** Where a time of the day is, in pixels. */
  top: (minutes: number) => number
  height: number
}

function RoomColumn({ room, rentals, top, height }: Readonly<RoomColumnProps>) {
  const title = roomTitle(room)
  // Two in the same room never overlap, but a short one is drawn taller than it lasts
  const lanes = lanesOf(rentals.map(spanOf), (LOWEST_PX / HOUR_PX) * 60)
  return (
    <section aria-label={title} className="w-44 min-w-44 flex-1">
      <h2 title={title} className="flex items-center px-2 text-sm font-semibold text-ink" style={{ height: TITLE_PX }}>
        <span className="line-clamp-2 [overflow-wrap:anywhere]">{title}</span>
      </h2>
      {rentals.length === 0 && <p className="sr-only">{RENTAL_MESSAGES.noneInDay}</p>}
      <ul className="relative" style={{ height: height + 2 * TOP_PX }}>
        {rentals.map((rental) => {
          const { start, end } = spanOf(rental)
          const { lane, lanes: count } = lanes.get(rental.id) as Lane
          const tall = Math.max(((end - start) / 60) * HOUR_PX, LOWEST_PX)
          return (
            <li key={rental.id} className="absolute px-1 py-px" style={{ top: top(start), height: tall, left: `${(lane / count) * 100}%`, width: `${100 / count}%` }}>
              <RentalInGrid rental={rental} twoLines={tall >= TWO_LINES_PX} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function RentalInGrid({ rental, twoLines }: Readonly<{ rental: RentalSummary; twoLines: boolean }>) {
  const link = useDrawerLink(`/clinic/rentals/${rental.id}`)
  const name = renterText(rental.renterName)
  const time = `${periodText(rental)}${rental.situation === 'due' ? ', pendente' : ''}`
  return (
    <Link
      {...link}
      title={name}
      aria-label={`${name}, ${time}`}
      className={cn(
        'flex h-full min-w-0 overflow-hidden rounded-md px-3 text-sm leading-5 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
        twoLines ? 'flex-col py-1' : 'items-center gap-1.5 text-xs',
        styleOf(rental),
      )}
    >
      <span className="min-w-0 truncate font-semibold">{name}</span>
      <span className={cn('truncate text-xs tabular-nums', !twoLines && 'max-w-[65%] shrink-0')}>{time}</span>
    </Link>
  )
}
