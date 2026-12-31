import { z } from 'zod'
import { addDays, addMonths, formatDateBr, isRealDate, saoPauloParts } from './appointments.js'
import type { Place, PlaceAmenity, Room, RoomAmenity } from './clinics.js'
import { PLACE_AMENITY_LABELS, ROOM_AMENITY_LABELS } from './clinics.js'
import { formatAmount } from './money.js'
import { digitsOf, isPhone, pageFields, searchKey, todayInSaoPaulo } from './patients.js'
import type { RoomPhoto } from './photos.js'
import { rentalSchema, SHIFT_TIMES, SHIFTS } from './rentals.js'
import type { RentalInput, RentalSituation, Shift } from './rentals.js'
import { weekdayOf, WEEKDAYS } from './schedule-settings.js'

/** Texts of SPEC-035: the search, the requests, the invitation and the own rentals. */
export const ROOM_MESSAGES = {
  weekday: 'Escolha o dia.',
  shift: 'Escolha o turno.',
  startsOn: 'Informe uma data de hoje até um ano à frente.',
  phone: 'Informe um telefone com DDD.',
  notFree: 'A sala já tem locação neste turno nas próximas 4 semanas.',
  past: 'Esta data já passou.',
  roomOutOfUse: (room: string) => `A sala pedida, ${room}, está fora de uso. Escolha outra.`,
  message: 'Use até 500 caracteres na mensagem.',
  city: 'Escolha uma cidade para ver as salas.',
  none: 'Nenhuma sala para alugar por enquanto.',
  tryAnother: 'Tente outro dia, turno ou cidade.',
  gone: 'Esta sala não está mais disponível.',
  noFreeShift: 'Sem turno livre nas próximas 4 semanas',
  alreadyAsked: 'Você já tem um pedido esperando resposta para esta sala.',
  sent: (place: string) => `Pedido enviado para ${place}.`,
  noRequests: 'Nenhum pedido recebido.',
  requestNotFound: 'Pedido não encontrado.',
  alreadyAnswered: 'Este pedido já foi respondido.',
  declined: 'Pedido recusado.',
  crpOfAnother: 'Já existe um locatário com este CRP ligado a outra conta. Corrija o cadastro antes de aceitar.',
  inviteAccepted: (place: string) => `Convite aceito. As locações em ${place} aparecem aqui.`,
  invalidInvite: 'Este convite não é válido. Peça um novo a quem aluga a sala.',
  ownInvite: 'Este convite é da sua própria conta.',
  alreadyLinked: 'Sua conta já está ligada a outro cadastro deste local.',
  noRentals: 'Você ainda não tem locações.',
} as const

// ── Free shifts ────────────────────────────────────────────────────────────

/** How many dates of each weekday are looked at, from tomorrow on. */
export const FREE_WEEKS = 4

/** The shifts of a weekday that no rental touches in the next weeks. */
export interface FreeDay {
  /** From Monday (1) to Sunday (7). */
  weekday: number
  shifts: Shift[]
}

/** From tomorrow to the last date looked at. */
export function freePeriod(today = todayInSaoPaulo()) {
  return { from: addDays(today, 1), to: addDays(today, FREE_WEEKS * 7) }
}

/** The free shifts of a room by weekday, from the one of tomorrow on; a day without any is left out (AC-5, AC-6). */
export function freeDays(rentals: { start: Date | string; end: Date | string }[], today = todayInSaoPaulo()): FreeDay[] {
  const taken = new Set<string>()
  for (const rental of rentals) {
    // A rental is within one day of Brasília (SPEC-034, AC-11)
    const [start, end] = [saoPauloParts(rental.start), saoPauloParts(rental.end)]
    for (const shift of SHIFTS) {
      if (start.time < SHIFT_TIMES[shift].end && end.time > SHIFT_TIMES[shift].start) taken.add(`${weekdayOf(start.date)} ${shift}`)
    }
  }
  return Array.from({ length: 7 }, (_, index) => weekdayOf(addDays(today, index + 1)))
    .map((weekday) => ({ weekday, shifts: SHIFTS.filter((shift) => !taken.has(`${weekday} ${shift}`)) }))
    .filter(({ shifts }) => shifts.length > 0)
}

const SHIFT_IN_TEXT: Record<Shift, string> = { morning: 'de manhã', afternoon: 'à tarde', evening: 'à noite' }
export const SHIFT_NAMES: Record<Shift, string> = { morning: 'Manhã', afternoon: 'Tarde', evening: 'Noite' }

const weekdayName = (weekday: number) => WEEKDAYS[weekday - 1].label.toLowerCase()

/** "quinta de manhã e à noite" or "quinta o dia todo". */
export function freeDayText({ weekday, shifts }: FreeDay) {
  const when = shifts.length === SHIFTS.length ? 'o dia todo' : shifts.map((shift) => SHIFT_IN_TEXT[shift]).join(' e ')
  return `${weekdayName(weekday)} ${when}`
}

/** "Livre: quinta de manhã, sexta o dia todo."; of a room free on every weekday, only the days that differ are named. */
export function freeText(free: FreeDay[]) {
  if (free.length === 0) return `${ROOM_MESSAGES.noFreeShift}.`
  const partly = free.filter(({ shifts }) => shifts.length < SHIFTS.length)
  if (free.length < 7 || partly.length > 4) return `Livre: ${free.map(freeDayText).join(', ')}.`
  if (partly.length === 0) return 'Livre: todos os dias, o dia todo.'
  return `Livre: ${partly.map(freeDayText).join(', ')}, nos outros dias o dia todo.`
}

// ── Search ─────────────────────────────────────────────────────────────────

/** Two spellings of the same place, such as "Vila Mariana" and "vila  mariana", are one (AC-3). */
export const samePlace = (one: string, other: string) => searchKey(one) === searchKey(other)

/** A filter that is not one is left out: the address of the page is typed by anyone. */
const optionalText = z
  .string()
  .optional()
  .catch(undefined)
  .transform((value) => value?.trim().slice(0, 100) || null)

export const roomSearchQuerySchema = z.object({
  city: optionalText,
  state: optionalText,
  neighbourhood: optionalText,
  weekday: z.coerce
    .number()
    .int()
    .min(1)
    .max(7)
    .optional()
    .catch(undefined)
    .transform((value) => value ?? null),
  shift: z
    .enum(SHIFTS)
    .optional()
    .catch(undefined)
    .transform((value) => value ?? null),
  ...pageFields,
})
export type RoomSearchQuery = z.output<typeof roomSearchQuerySchema>

export interface RoomCity {
  city: string
  state: string
  neighbourhoods: string[]
}

/** Where there are rooms to rent (AC-2). */
export interface RoomPlaces {
  cities: RoomCity[]
}

/** Only what who searches may see of a room (AC-11). */
export interface FoundRoom {
  id: string
  name: string
  placeName: string
  street: string
  number: string
  district: string
  hourlyPrice: string | null
  shiftPrice: string | null
  /** Of the day asked for or, without one, of the first one with a free shift; null without any (AC-5). */
  free: FreeDay | null
  /** The ones of the room and then of the place; in the list, only the first (SPEC-036, AC-11). */
  photos: RoomPhoto[]
}

export interface RoomSearch {
  rooms: FoundRoom[]
  total: number
  page: number
  size: number
  /** With no room in the neighbourhood, the one of the same city with the most, on the same day and shift (AC-7). */
  elsewhere: { neighbourhood: string; rooms: number } | null
}

export interface RoomToRent extends Omit<FoundRoom, 'free'> {
  city: string
  state: string
  seats: number
  amenities: RoomAmenity[]
  placeAmenities: PlaceAmenity[]
  free: FreeDay[]
  /** She already has a request waiting for it (AC-13). */
  requested: boolean
  /** The one of her last request, to fill in the form. */
  phone: string | null
}

export const roomName = ({ name, placeName }: { name: string; placeName: string }) => `${name}, ${placeName}`

export const addressText = ({ street, number, district, city }: Pick<Place, 'street' | 'number' | 'district'> & { city?: string }) =>
  [street, number, district, city].filter(Boolean).join(', ')

/** "R$ 45,00 por hora, R$ 150,00 por turno", or only the one it has. */
export function pricesText({ hourlyPrice, shiftPrice }: Pick<Room, 'hourlyPrice' | 'shiftPrice'>) {
  return [hourlyPrice && `${formatAmount(hourlyPrice)} por hora`, shiftPrice && `${formatAmount(shiftPrice)} por turno`].filter(Boolean).join(', ')
}

/** "a", "a e b" or "a, b e c". */
const listed = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`)
const inSentence = (label: string) => (label === 'Wi-Fi' ? label : label.toLowerCase())

/** "Sala para até 3 pessoas, com isolamento acústico. O local tem recepção, Wi-Fi e entrada acessível.": only what it has (AC-10). */
export function aboutRoom({ seats, amenities, placeAmenities }: Pick<RoomToRent, 'seats' | 'amenities' | 'placeAmenities'>) {
  const room = `Sala para ${seats === 1 ? '1 pessoa' : `até ${seats} pessoas`}`
  const has = listed(amenities.map((amenity) => inSentence(ROOM_AMENITY_LABELS[amenity])))
  const place = listed(placeAmenities.map((amenity) => inSentence(PLACE_AMENITY_LABELS[amenity])))
  return `${room}${has && `, com ${has}`}.${place && ` O local tem ${place}.`}`
}

const roomsCount = (count: number) => (count === 1 ? '1 sala' : `${count.toLocaleString('pt-BR')} salas`)

/** "3 salas em Pinheiros". */
export const foundText = (count: number, where: string) => `${roomsCount(count)} em ${where}`

/** "Nenhuma sala em Butantã na quinta à tarde" (AC-7). */
export function notFoundText(where: string, { weekday, shift }: Pick<RoomSearchQuery, 'weekday' | 'shift'>) {
  const day = weekday && ` ${weekday > 5 ? 'no' : 'na'} ${weekdayName(weekday)}`
  return `Nenhuma sala em ${where}${day || ''}${shift ? ` ${SHIFT_IN_TEXT[shift]}` : ''}`
}

/** "Há 3 salas em Pinheiros, no mesmo dia.": what is the same, only when it was asked for. */
export function elsewhereText({ neighbourhood, rooms }: NonNullable<RoomSearch['elsewhere']>, { weekday, shift }: Pick<RoomSearchQuery, 'weekday' | 'shift'>) {
  const same = [weekday && 'dia', shift && 'turno'].filter(Boolean).join(' e ')
  return `Há ${foundText(rooms, neighbourhood)}${same && `, no mesmo ${same}`}.`
}

// ── Request ────────────────────────────────────────────────────────────────

export const REQUEST_LIMIT = { count: 20, hours: 24 } as const
export const MAX_REQUEST_MESSAGE = 500

/** When she wants the room: every week on a weekday or, with a null one, on a single day. */
export interface RequestedTime {
  weekday: number | null
  shift: Shift
  /** From when or, of a single day, that day (YYYY-MM-DD). */
  startsOn: string
}

export const roomRequestSchema = z.object({
  weekday: z.int({ error: ROOM_MESSAGES.weekday }).min(1, { error: ROOM_MESSAGES.weekday }).max(7, { error: ROOM_MESSAGES.weekday }).nullable(),
  shift: z.enum(SHIFTS, { error: ROOM_MESSAGES.shift }),
  startsOn: z
    .unknown()
    .refine((value): value is string => isRealDate(value) && value >= todayInSaoPaulo() && value <= addMonths(todayInSaoPaulo(), 12), { error: ROOM_MESSAGES.startsOn })
    .transform((value) => value as string),
  phone: z.string({ error: ROOM_MESSAGES.phone }).transform(digitsOf).refine(isPhone, { error: ROOM_MESSAGES.phone }),
  message: z
    .string({ error: ROOM_MESSAGES.message })
    .nullish()
    .transform((value) => value?.trim() || null)
    .refine((value) => value === null || value.length <= MAX_REQUEST_MESSAGE, { error: ROOM_MESSAGES.message }),
})
export interface RoomRequestInput extends RequestedTime {
  phone: string
  message?: string | null
}
export type RoomRequestData = z.output<typeof roomRequestSchema>

/** The first date it is for: on or after the one asked for, on the weekday. */
export function firstDateOf({ weekday, startsOn }: Pick<RequestedTime, 'weekday' | 'startsOn'>) {
  return weekday === null ? startsOn : addDays(startsOn, (weekday - weekdayOf(startsOn) + 7) % 7)
}

/** "Toda quinta de manhã, desde 07/01/2027" or "Sexta, 08/01/2027, à noite" (AC-18). */
export function requestedText({ weekday, shift, startsOn }: RequestedTime) {
  if (weekday === null) return `${WEEKDAYS[weekdayOf(startsOn) - 1].label}, ${formatDateBr(startsOn)}, ${SHIFT_IN_TEXT[shift]}`
  return `${everyText(weekday)} ${SHIFT_IN_TEXT[shift]}, desde ${formatDateBr(startsOn)}`
}

/** "Toda quinta" or "Todo domingo". */
export const everyText = (weekday: number) => `${weekday > 5 ? 'Todo' : 'Toda'} ${weekdayName(weekday)}`

export type RoomRequestStatus = 'waiting' | 'accepted' | 'declined'
export const REQUEST_STATUS_LABELS: Record<RoomRequestStatus, string> = { waiting: 'Novo', accepted: 'Aceito', declined: 'Recusado' }

/** A request, as who sublets the room sees it (AC-18). */
export interface ReceivedRequest extends RequestedTime {
  id: string
  name: string
  crp: string
  phone: string
  message: string | null
  roomId: string
  roomName: string
  status: RoomRequestStatus
  receivedAt: string
  /** If who asks is in the list of renters, as a record only or already seeing the own rentals (AC-22). */
  known: 'no' | 'record' | 'linked'
}

export interface ReceivedRequests {
  requests: ReceivedRequest[]
  total: number
  page: number
  size: number
}

/** The rental booked with "Aceitar e locar": the one of SPEC-034, for who asked. */
export const requestAcceptSchema = z
  .looseObject({})
  // Who rents comes from the request; any id here makes the amount required, which it is not in own use
  .transform((input) => ({ ...input, renterId: 'request' }))
  .pipe(rentalSchema)
/** The list of the requests, and the one of the own rentals. */
export const pageQuerySchema = z.object(pageFields)
export type PageQuery = z.output<typeof pageQuerySchema>

export type RequestAcceptInput = Omit<RentalInput, 'renterId'>
export type RequestAcceptData = z.output<typeof requestAcceptSchema>

/** What accepting does besides booking, said before (AC-19, AC-22). */
export function acceptText({ name, known }: Pick<ReceivedRequest, 'name' | 'known'>) {
  const first = name.split(' ')[0]
  if (known === 'linked') return `${first} já está na sua lista e vê as próprias locações.`
  if (known === 'record') return `${first} já está na sua lista e passa a ver também as locações anteriores.`
  return `${first} entra na sua lista de locatários e passa a ver as próprias locações.`
}

// ── Own rentals ────────────────────────────────────────────────────────────

export const DECLINED_DAYS = 30

export interface MyRequest extends RequestedTime {
  id: string
  roomName: string
  placeName: string
  status: 'waiting' | 'declined'
}

/** A rental of who rents: nothing of the other renters, nor of what the clinic wrote about her (AC-36). */
export interface MyRental {
  id: string
  placeName: string
  roomName: string
  start: string
  end: string
  amount: string
  status: 'scheduled' | 'cancelled'
  /** Null without a charge, or cancelled. */
  situation: RentalSituation | null
}

export interface MyRentals {
  requests: MyRequest[]
  rentals: MyRental[]
  total: number
  page: number
  size: number
}

// ── Invitation ─────────────────────────────────────────────────────────────

export const INVITE_DAYS = 7
export const inviteTokenSchema = z.object({ token: z.string({ error: ROOM_MESSAGES.invalidInvite }).min(1, { error: ROOM_MESSAGES.invalidInvite }).max(200, { error: ROOM_MESSAGES.invalidInvite }) })
export interface RentalInvite {
  placeName: string
}
