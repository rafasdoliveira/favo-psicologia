import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { addDays, isRealDate, renterText, roomTitle, saoPauloParts, todayInSaoPaulo } from '@favo/shared'
import type { RentalSummary, Room } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { Button, buttonStyles } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { dismissNotices } from '@/components/ui/sonner'
import { useAuth } from '@/contexts/AuthContext'
import { useRoomsQuery } from '@/hooks/queries/useClinic'
import { useRentalsQuery } from '@/hooks/queries/useRentals'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { useFilters } from '@/hooks/useFilters'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { SituationBadge } from '@/pages/finances/parts'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { dayTitle, minutesOf, timeOf } from '@/pages/schedule/grid'
import { OccupationGrid } from './OccupationGrid'
import { NoRooms, PartHeading } from './parts'

/** The hours in which a room is offered as free, where the shifts are too. */
const OPENS = 8 * 60
const CLOSES = 22 * 60

/** The day of the address, or today (AC-2). */
function useDay() {
  const [params] = useSearchParams()
  const today = todayInSaoPaulo()
  const asked = params.get('date')
  return { today, date: isRealDate(asked) ? asked : today }
}

/** The day is the title on the computer; on the phone, where the buttons take the room, it is below the tabs. */
export function OccupationHeading() {
  const wide = useWideScreen()
  const { seesPatients } = useAuth()
  const { date, today } = useDay()
  const [params] = useSearchParams()
  const inUse = useRoomsQuery().data?.rooms.filter((room) => !room.outOfUse) ?? []
  // On the phone, the room on the screen
  const room = wide || inUse.length === 0 ? '' : `&room=${params.get('room') ?? inUse[0].id}`
  const rent = useDrawerLink(`/clinic/rentals/new?date=${date}${room}`)
  return (
    <PartHeading title={wide ? dayTitle(date, today) : seesPatients ? 'Clínica' : 'Ocupação'} live={wide}>
      {wide && <DayButtons />}
      {inUse.length > 0 && (
        <Link {...rent} className={buttonStyles()}>
          Locar sala
        </Link>
      )}
    </PartHeading>
  )
}

function DayButtons() {
  const { date } = useDay()
  const filter = useFilters()
  const go = (day: string | null) => {
    dismissNotices()
    filter({ date: day })
  }
  const arrow = (label: string, days: number, icon: ReactNode) => (
    <Button variant="soft" size="icon" aria-label={label} onClick={() => go(addDays(date, days))}>
      {icon}
    </Button>
  )
  return (
    <div className="flex items-center gap-2">
      {arrow('Dia anterior', -1, <ChevronLeft className="h-5 w-5" aria-hidden="true" />)}
      <Button variant="soft" onClick={() => go(null)}>
        Hoje
      </Button>
      {arrow('Próximo dia', 1, <ChevronRight className="h-5 w-5" aria-hidden="true" />)}
    </div>
  )
}

/** `/clinic`: who is in each room on a day, in a grid on the computer and one room at a time on the phone (SPEC-034). */
export function OccupationPage() {
  const wide = useWideScreen()
  const { date, today } = useDay()
  const rooms = useRoomsQuery()
  const rentals = useRentalsQuery(date)
  const failed = [rooms, rentals].filter((query) => query.isError)
  const inTheDay = rentals.data?.rentals
  // One out of use stays while it still has someone in it (AC-4)
  const shown = rooms.data?.rooms.filter((room) => !room.outOfUse || inTheDay?.some(({ roomId }) => roomId === room.id))
  return (
    <>
      {!wide && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 aria-live="polite" className="text-lg font-bold text-ink">
            {dayTitle(date, today)}
          </h2>
          <DayButtons />
        </div>
      )}
      {/* Without one of the two, a room that is taken would look free (AC-34) */}
      {(rooms.isPending || rentals.isPending) && <p className="text-sm text-muted">Carregando...</p>}
      {failed.length > 0 && <LoadFailure onRetry={() => failed.forEach((query) => void query.refetch())} />}
      {shown && inTheDay && (shown.length === 0 ? <NoRooms /> : wide ? <OccupationGrid rooms={shown} rentals={inTheDay} /> : <OneRoom rooms={shown} rentals={inTheDay} date={date} />)}
    </>
  )
}

interface OneRoomProps {
  rooms: Room[]
  rentals: RentalSummary[]
  date: string
}

function OneRoom({ rooms, rentals, date }: Readonly<OneRoomProps>) {
  const [params] = useSearchParams()
  const filter = useFilters()
  const room = rooms.find(({ id }) => id === params.get('room')) ?? rooms[0]
  const taken = rentals.filter(({ roomId }) => roomId === room.id).map((rental) => ({ rental, ...timesOf(rental) }))
  const free = room.outOfUse ? [] : freeBetween(taken)
  const rows = [...taken, ...free.map((time) => ({ rental: null, ...time }))].sort((a, b) => a.start - b.start)
  return (
    <div className="space-y-5">
      <ChoiceField label="Sala">
        {(props) => <Select {...props} value={room.id} options={rooms.map((one) => ({ value: one.id, label: roomTitle(one) }))} onChange={(id) => filter({ room: id })} />}
      </ChoiceField>
      <ul aria-label={`Horários de ${room.name}`} className="divide-y divide-line border-b border-line">
        {rows.map(({ rental, start, end }) =>
          rental ? <TakenTime key={rental.id} rental={rental} time={`${timeOf(start)} às ${timeOf(end)}`} /> : <FreeTime key={start} to={`/clinic/rentals/new?room=${room.id}&date=${date}&start=${timeOf(start)}&end=${timeOf(end)}`} time={`${timeOf(start)} às ${timeOf(end)}`} />,
        )}
      </ul>
    </div>
  )
}

const timesOf = ({ start, end }: RentalSummary) => ({ start: minutesOf(saoPauloParts(start).time), end: minutesOf(saoPauloParts(end).time) })

/** What is left of the day of a room, between its opening and its closing. */
function freeBetween(taken: { start: number; end: number }[]) {
  const free: { start: number; end: number }[] = []
  let from = OPENS
  for (const { start, end } of [...taken, { start: CLOSES, end: CLOSES }].sort((a, b) => a.start - b.start)) {
    const until = Math.min(start, CLOSES)
    if (until > from) free.push({ start: from, end: until })
    from = Math.max(from, end)
  }
  return free
}

const ROW = 'flex items-center justify-between gap-3 py-3'

function RowText({ title, time }: Readonly<{ title: ReactNode; time: string }>) {
  return (
    <div className="min-w-0">
      <p className="text-base font-semibold text-ink [overflow-wrap:anywhere]">{title}</p>
      <p className="text-sm text-muted tabular-nums">{time}</p>
    </div>
  )
}

function TakenTime({ rental, time }: Readonly<{ rental: RentalSummary; time: string }>) {
  const link = useDrawerLink(`/clinic/rentals/${rental.id}`)
  return (
    <li className={`${ROW} relative hover:bg-canvas`}>
      <RowText
        title={
          <Link
            {...link}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary"
          >
            {renterText(rental.renterName)}
          </Link>
        }
        time={time}
      />
      {rental.situation && <SituationBadge situation={rental.situation} />}
    </li>
  )
}

function FreeTime({ to, time }: Readonly<{ to: string; time: string }>) {
  return (
    <li className={ROW}>
      <RowText title="Livre" time={time} />
      <Link {...useDrawerLink(to)} aria-label={`Locar, ${time}`} className={buttonStyles({ variant: 'soft' })}>
        Locar
      </Link>
    </li>
  )
}
