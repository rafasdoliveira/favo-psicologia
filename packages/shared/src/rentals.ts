import { z } from 'zod'
import { addDays, addMonths, APPOINTMENT_MESSAGES, changeScope, formatDateBr, isRealDate, saoPauloParts, scheduleDate, scheduleTime } from './appointments.js'
import type { Situation } from './billing.js'
import type { Room } from './clinics.js'
import { amount, FEE_MESSAGE, formatAmount, parseFee } from './money.js'
import { pageFields } from './patients.js'
import { PAYMENT_MESSAGES } from './payments.js'

/** The clinic keeps the room for itself: a rental without a renter, an amount or a situation (SPEC-034, AC-10). */
export const OWN_USE = 'own'
export const OWN_USE_LABEL = 'Uso próprio'

export const CHARGES = ['hour', 'shift'] as const
export type Charge = (typeof CHARGES)[number]
export const CHARGE_LABELS: Record<Charge, string> = { hour: 'Por hora', shift: 'Por turno' }

export const SHIFTS = ['morning', 'afternoon', 'evening'] as const
export type Shift = (typeof SHIFTS)[number]
export const SHIFT_TIMES: Record<Shift, { start: string; end: string }> = {
  morning: { start: '08:00', end: '12:00' },
  afternoon: { start: '14:00', end: '18:00' },
  evening: { start: '18:00', end: '22:00' },
}
export const SHIFT_LABELS: Record<Shift, string> = {
  morning: 'Manhã, das 08:00 às 12:00',
  afternoon: 'Tarde, das 14:00 às 18:00',
  evening: 'Noite, das 18:00 às 22:00',
}

/** The shift that starts at a time, to fill in the form of a rental charged by it. */
export function shiftAt(start: string) {
  return SHIFTS.find((shift) => SHIFT_TIMES[shift].start === start) ?? null
}

/** If these are exactly the times of a shift. */
export function isShift(times: { start: string; end: string }) {
  const shift = shiftAt(times.start)
  return shift !== null && SHIFT_TIMES[shift].end === times.end
}

/** "07/01 a 28/01/2027", with both years when they differ. */
function daysText(first: string, last: string) {
  const from = formatDateBr(first)
  return `${first.slice(0, 4) === last.slice(0, 4) ? from.slice(0, 5) : from} a ${formatDateBr(last)}`
}

const rentals = (count: number) => (count === 1 ? '1 locação' : `${count} locações`)

/** "Sala 1" takes the feminine; what else a room may be called is not known, so its text agrees with nothing. */
const isSala = (room: string) => /^salas?(\s|$)/i.test(room)

const isTaken = (room: string) => (isSala(room) ? `A ${room} está ocupada` : `${room}: horário ocupado`)

/** Texts of SPEC-034, as who sublets reads them. */
export const RENTAL_MESSAGES = {
  renter: 'Escolha o locatário.',
  room: 'Escolha uma sala em uso.',
  charge: 'Escolha a cobrança.',
  date: APPOINTMENT_MESSAGES.date,
  time: APPOINTMENT_MESSAGES.time,
  end: 'O fim deve ser depois do início.',
  pastMidnight: 'Uma das locações seguintes passaria da meia-noite. Mude somente esta.',
  seriesClash: 'Duas locações desta série ficariam na mesma sala e no mesmo horário. Mude somente esta.',
  shift: 'Escolha o turno.',
  until: 'Informe uma data final até um ano depois da primeira.',
  amount: FEE_MESSAGE,
  month: 'Informe um mês válido.',
  noRooms: 'Nenhuma sala em uso.',
  noneToday: 'Nenhuma locação hoje.',
  noneInDay: 'Nenhuma locação neste dia.',
  noneInMonth: 'Nenhuma locação neste mês.',
  notFound: 'Locação não encontrada.',
  alreadyCancelled: 'Esta locação foi cancelada e não pode ser alterada.',
  outdated: 'Esta locação foi alterada em outra aba ou aparelho. Confira os dados atuais antes de salvar de novo.',
  undoToChangeAmount: PAYMENT_MESSAGES.undoToChangeFee,
  notCharged: 'Esta locação não tem cobrança.',
  paid: PAYMENT_MESSAGES.paid,
  undone: PAYMENT_MESSAGES.undone,
  count: rentals,
  inRooms: (count: number) => (count === 0 ? 'em nenhuma sala' : `em ${count} ${count === 1 ? 'sala' : 'salas'}`),
  taken: isTaken,
  takenInDates: (room: string, dates: number, of: number) => `${isTaken(room)} em ${dates} das ${of} datas`,
  use: (room: string) => (isSala(room) ? `Usar a ${room}` : `Usar ${room}`),
  used: (room: string) => `Sala trocada para ${room}.`,
  each: 'De cada locação.',
  leavesPayments: 'O pagamento deixa de contar em Recebimentos.',
  paidLeavePayments: 'As canceladas que já foram pagas deixam de contar em Recebimentos.',
  created: (room: string, renter: string | null) => {
    if (renter === null) return 'Horário reservado para uso próprio.'
    return isSala(room) ? `${room} locada para ${renter}.` : `Locação de ${renter} marcada em ${room}.`
  },
  seriesCreated: (count: number, first: string, last: string) => `${rentals(count)} marcadas, de ${daysText(first, last)}.`,
  /** With the date, such as "31/12", only when it is another one. */
  moved: (renter: string | null, time: string, date?: string) => `${renter === null ? 'Uso próprio mudado' : `Locação de ${renter} mudada`} para ${date ? `${date}, às` : 'as'} ${time}.`,
  updated: (count: number) => (count === 1 ? 'Locação atualizada.' : `${count} locações atualizadas.`),
  cancelled: (count: number) => (count === 1 ? 'Locação cancelada.' : `${count} locações canceladas.`),
} as const

// ── The amount ─────────────────────────────────────────────────────────────

export function minutesBetween(start: string, end: string) {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  return minutes(end) - minutes(start)
}

const centsOf = (value: string) => BigInt(value.replace('.', ''))
const amountFrom = (cents: bigint) => `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`

/** What a rental costs by the prices of its room, in exact cents and half up; null without that price. */
export function proposedAmount(room: Pick<Room, 'hourlyPrice' | 'shiftPrice'>, charge: Charge, minutes: number) {
  if (charge === 'shift') return room.shiftPrice
  if (room.hourlyPrice === null || !Number.isInteger(minutes) || minutes <= 0) return null
  return amountFrom((centsOf(room.hourlyPrice) * BigInt(minutes) * 2n + 60n) / 120n)
}

/** The amount of each one times how many there are. */
export function totalAmount(value: string, count: number) {
  return amountFrom(centsOf(value) * BigInt(count))
}

/** What was typed as an amount, in the form of the API; null while it is not one. */
export function typedAmount(typed: string) {
  return amount.safeParse(parseFee(typed)).data ?? null
}

/** "2 horas", "1 hora e 30 minutos" or "45 minutos". */
export function durationText(minutes: number) {
  const parts = [
    [Math.floor(minutes / 60), 'hora'],
    [minutes % 60, 'minuto'],
  ] as const
  return parts
    .filter(([count]) => count > 0)
    .map(([count, unit]) => `${count} ${unit}${count === 1 ? '' : 's'}`)
    .join(' e ')
}

const WEEKDAYS = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados']

/** The dates of a rental, which repeats every week or happens once. */
export function rentalDates(first: string, until: string | null) {
  const dates = [first]
  if (until === null) return dates
  for (let date = addDays(first, 7); date <= until; date = addDays(date, 7)) dates.push(date)
  return dates
}

/** "4 quintas a R$ 160,00 por turno." or "2 horas a R$ 45,00.": where the amount proposed comes from (AC-7, AC-8). */
export function amountOrigin(price: string, charge: Charge, minutes: number, dates: string[]) {
  const days = dates.length > 1 ? `${dates.length} ${WEEKDAYS[new Date(`${dates[0]}T00:00:00Z`).getUTCDay()]}` : ''
  if (charge === 'shift') return `${days || '1 turno'} a ${formatAmount(price)}${days && ' por turno'}.`
  return `${days && `${days}, `}${durationText(minutes)} a ${formatAmount(price)}.`
}

// ── Schemas ────────────────────────────────────────────────────────────────

const id = (error: string) => z.string({ error }).min(1, { error })

const when = {
  roomId: id(RENTAL_MESSAGES.room),
  charge: z.enum(CHARGES, { error: RENTAL_MESSAGES.charge }),
  date: scheduleDate(RENTAL_MESSAGES.date),
  /** Of a rental by the hour. */
  start: scheduleTime.nullish(),
  end: scheduleTime.nullish(),
  /** Of a rental by the shift, which has its own times. */
  shift: z.enum(SHIFTS, { error: RENTAL_MESSAGES.shift }).nullish(),
  /** Of each rental; not asked in one for own use. */
  amount: amount.nullish().transform((value) => value ?? null),
}

/** Said along with what is wrong in the other fields. */
const ALONG = { when: ({ value }: { value: unknown }) => typeof value === 'object' && value !== null }

interface When {
  charge?: unknown
  start?: string | null
  end?: string | null
  shift?: Shift | null
}

function checkTimes({ charge, start, end, shift }: When, context: z.RefinementCtx) {
  const refuse = (field: string, message: string) => context.addIssue({ code: 'custom', path: [field], message })
  if (charge === 'shift') {
    if (!shift) refuse('shift', RENTAL_MESSAGES.shift)
    return
  }
  if (charge !== 'hour') return
  if (!start) refuse('start', RENTAL_MESSAGES.time)
  if (!end) refuse('end', RENTAL_MESSAGES.time)
  if (start && end && scheduleTime.safeParse(start).success && end <= start) refuse('end', RENTAL_MESSAGES.end)
}

/** With the times of the shift in place of its name. */
function withTimes<Data extends When>({ shift, start, end, ...data }: Data) {
  const times = data.charge === 'shift' ? SHIFT_TIMES[shift as Shift] : { start: start as string, end: end as string }
  return { ...data, ...times }
}

export const rentalSchema = z
  .object({ renterId: id(RENTAL_MESSAGES.renter), ...when, repeatUntil: z.unknown().optional().transform((value) => value ?? null) })
  .superRefine((input, context) => {
    checkTimes(input, context)
    if (input.renterId !== OWN_USE && (input.amount ?? null) === null) context.addIssue({ code: 'custom', path: ['amount'], message: RENTAL_MESSAGES.amount })
    if ((input.repeatUntil ?? null) === null || !isRealDate(input.date)) return
    const until = input.repeatUntil
    if (!isRealDate(until) || until <= input.date || until > addMonths(input.date, 12)) {
      context.addIssue({ code: 'custom', path: ['repeatUntil'], message: RENTAL_MESSAGES.until })
    }
  }, ALONG)
  .transform((input) => {
    const own = input.renterId === OWN_USE
    return { ...withTimes(input), renterId: own ? null : input.renterId, amount: own ? null : input.amount, repeatUntil: input.repeatUntil as string | null }
  })

/** Every field is required: the renter does not change (AC-19). */
export const rentalChangeSchema = z
  .object({
    ...when,
    scope: changeScope,
    /** The one of the rental as it was opened: a newer one refuses the change (AC-23). */
    revision: z.int({ error: APPOINTMENT_MESSAGES.revision }).min(1, { error: APPOINTMENT_MESSAGES.revision }),
  })
  .superRefine(checkTimes, ALONG)
  .transform(withTimes)

export const rentalCancelSchema = z.object({ scope: changeScope })
export const rentalDayQuerySchema = z.object({ date: scheduleDate(RENTAL_MESSAGES.date) })
export const rentalMonthQuerySchema = z.object({
  month: z.string({ error: RENTAL_MESSAGES.month }).refine((month) => isRealDate(`${month}-01`) && month >= '1900-01' && month <= '2100-12', { error: RENTAL_MESSAGES.month }),
  ...pageFields,
})

export type RentalInput = Omit<z.input<typeof rentalSchema>, 'date' | 'repeatUntil'> & { date: string; repeatUntil?: string | null }
export type RentalData = z.output<typeof rentalSchema>
export type RentalChangeInput = Omit<z.input<typeof rentalChangeSchema>, 'date'> & { date: string }
export type RentalChangeData = z.output<typeof rentalChangeSchema>
export type RentalMonthQuery = z.output<typeof rentalMonthQuerySchema>

// ── Contract of the routes ─────────────────────────────────────────────────

/** Where the payment stands, by the rules of SPEC-008; null for "Sem cobrança" and for own use. */
export type RentalSituation = Exclude<Situation, 'cancelled'>

export interface RentalSummary {
  id: string
  roomId: string
  roomName: string
  /** Null in "Uso próprio". */
  renterName: string | null
  start: string
  end: string
  /** In reais, with two decimals; null in "Uso próprio". */
  amount: string | null
  situation: RentalSituation | null
}

export interface Rental extends RentalSummary {
  charge: Charge
  status: 'scheduled' | 'cancelled'
  /** The day it was paid (YYYY-MM-DD). */
  paidOn: string | null
  seriesId: string | null
  /** Goes up at each change; the payment leaves it. */
  revision: number
}

export interface RentalList {
  rentals: RentalSummary[]
}

export interface RentalChanged {
  rental: Rental
  changed: number
}

/** What is in the way of a rental: another one in the same room. */
export interface RentalClash {
  renterName: string | null
  start: string
  end: string
}

/** The 409 of a room already taken; nothing is saved (AC-12 to AC-14). */
export interface RentalTaken {
  message: string
  taken: {
    roomName: string
    /** How many of the dates asked for are taken, and how many were asked for. */
    dates: number
    of: number
    /** The first five. */
    clashes: RentalClash[]
    more: number
    /** The first room, by the name, free in all the dates. */
    free: { id: string; name: string } | null
  }
}

export interface RentalMonth {
  received: string
  due: string
  upcoming: string
  counts: { received: number; due: number; upcoming: number }
  rentals: RentalSummary[]
  total: number
  page: number
  size: number
}

export interface ClinicHome {
  /** Of today, in order; "Uso próprio" does not count (AC-32). */
  today: RentalSummary[]
  /** In how many rooms they are. */
  rooms: number
  month: { received: string; paid: number }
  /** Of any date. */
  due: { amount: string; rentals: number }
  /** Waiting for an answer (SPEC-035, AC-25). */
  newRequests: number
}

export const renterText = (name: string | null) => name ?? OWN_USE_LABEL

/** "14:00 às 18:00", in Brasília. */
export function periodText({ start, end }: { start: string; end: string }) {
  return `${saoPauloParts(start).time} às ${saoPauloParts(end).time}`
}

/** What the 409 says under its title: who has the room, when, and which one is free (AC-12 to AC-14). */
export function takenText({ of, clashes, more, free }: RentalTaken['taken']) {
  const who = clashes.map((clash) => {
    const date = of > 1 ? `${formatDateBr(saoPauloParts(clash.start).date)}: ` : ''
    return `${date}${renterText(clash.renterName)}, das ${periodText(clash)}`
  })
  const when = of > 1 ? 'nesses horários' : 'nesse horário'
  return {
    clashes: more > 0 ? [...who, `e mais ${more}`] : who,
    free: free ? (isSala(free.name) ? `A ${free.name} está livre ${when}.` : `${free.name}: livre ${when}.`) : `Nenhuma outra sala está livre ${when}.`,
  }
}
