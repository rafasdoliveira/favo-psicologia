import type { Photo } from './photos.js'
import { z } from 'zod'
import { isCrp } from './auth.js'
import { amountOf } from './money.js'
import { digitsOf, optionalEmail, optionalPhone, searchKey } from './patients.js'

/** Texts of SPEC-033 (the place, the rooms and the renters), as who sublets reads them. */
export const CLINIC_MESSAGES = {
  placeName: 'Informe o nome do local, com 3 a 200 caracteres.',
  zipCode: 'Informe um CEP com 8 números.',
  number: 'Informe o número, ou S/N.',
  street: 'Informe a rua.',
  district: 'Informe o bairro.',
  city: 'Informe a cidade.',
  state: 'Escolha o estado.',
  amenity: 'Escolha entre as opções da lista.',
  placeSaved: 'Dados do local salvos.',
  placeFirst: 'Cadastre o local antes das salas.',
  roomName: 'Informe o nome da sala, com até 60 caracteres.',
  roomNameTaken: 'Você já tem uma sala com este nome.',
  seats: 'Informe de 1 a 100 pessoas.',
  noPrice: 'Informe o valor por hora, por turno ou os dois.',
  price: 'Informe um valor de R$ 0,01 a R$ 99.999,99.',
  choice: 'Informe sim ou não.',
  noRooms: 'Nenhuma sala cadastrada.',
  roomCreated: 'Sala cadastrada.',
  roomUpdated: 'Sala atualizada.',
  roomNotFound: 'Sala não encontrada.',
  renterName: 'Informe o nome completo.',
  crp: 'Informe o CRP no formato 00/000000.',
  crpTaken: 'Já existe um locatário com este CRP.',
  noRenters: 'Nenhum locatário cadastrado.',
  renterCreated: 'Locatário cadastrado.',
  renterUpdated: 'Locatário atualizado.',
  renterNotFound: 'Locatário não encontrado.',
  inviteEmail: 'Informe o e-mail para enviar o convite.',
  inviteSent: 'Convite enviado.',
  inviteFailed: 'Locatário salvo, mas o convite não foi enviado. Abra o cadastro e marque o convite outra vez.',
} as const

export const STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const
export type State = (typeof STATES)[number]

export const PLACE_AMENITIES = ['accessible_entrance', 'reception', 'wifi', 'parking'] as const
export type PlaceAmenity = (typeof PLACE_AMENITIES)[number]
export const PLACE_AMENITY_LABELS: Record<PlaceAmenity, string> = {
  accessible_entrance: 'Entrada acessível',
  reception: 'Recepção',
  wifi: 'Wi-Fi',
  parking: 'Estacionamento',
}

export const ROOM_AMENITIES = ['soundproofing', 'children_material', 'couch'] as const
export type RoomAmenity = (typeof ROOM_AMENITIES)[number]
export const ROOM_AMENITY_LABELS: Record<RoomAmenity, string> = {
  soundproofing: 'Isolamento acústico',
  children_material: 'Material para crianças',
  couch: 'Divã',
}

const MAX_SEATS = 100
const GROUP_FROM = 5

/** "até 3" or, from five people on, "grupo, até 10" (AC-9). */
export function seatsText(seats: number) {
  return seats >= GROUP_FROM ? `grupo, até ${seats}` : `até ${seats}`
}

/** "Sala 1, até 3 pessoas" or "Sala 3, grupo, até 10" (SPEC-034, AC-1). */
export function roomTitle({ name, seats }: Pick<Room, 'name' | 'seats'>) {
  const people = seats === 1 ? ' pessoa' : ' pessoas'
  return `${name}, ${seatsText(seats)}${seats >= GROUP_FROM ? '' : people}`
}

/** "04000000" as "04000-000". */
export function formatZipCode(zipCode: string) {
  return `${zipCode.slice(0, 5)}-${zipCode.slice(5)}`
}

const text = (min: number, max: number, error: string) => z.string({ error }).trim().min(min, { error }).max(max, { error })

/** Some of a list, each once and in the order of the list. */
const someOf = <Value extends string>(values: readonly [Value, ...Value[]]) =>
  z
    .array(z.enum(values, { error: CLINIC_MESSAGES.amenity }), { error: CLINIC_MESSAGES.amenity })
    .default([])
    .transform((chosen) => values.filter((value) => chosen.includes(value)))

export const placeSchema = z.object({
  name: text(3, 200, CLINIC_MESSAGES.placeName),
  zipCode: z
    .string({ error: CLINIC_MESSAGES.zipCode })
    .transform(digitsOf)
    .refine((digits) => digits.length === 8, { error: CLINIC_MESSAGES.zipCode }),
  number: text(1, 20, CLINIC_MESSAGES.number),
  street: text(3, 200, CLINIC_MESSAGES.street),
  district: text(2, 100, CLINIC_MESSAGES.district),
  city: text(2, 100, CLINIC_MESSAGES.city),
  state: z.enum(STATES, { error: CLINIC_MESSAGES.state }),
  amenities: someOf(PLACE_AMENITIES),
})
export type PlaceInput = z.input<typeof placeSchema>
/** Where the rooms of the account are (AC-1 to AC-5). */
export type Place = z.output<typeof placeSchema>

const price = amountOf(CLINIC_MESSAGES.price)
  .refine((value) => Number(value) > 0, { error: CLINIC_MESSAGES.price })
  .nullish()
  .transform((value) => value ?? null)

/** Required: left out of a change, a default would put the room back in use, or show it to who looks for one. */
const choice = z.boolean({ error: CLINIC_MESSAGES.choice })

const isGiven = (value: unknown) => value !== null && value !== undefined

export const roomSchema = z
  .object({
    name: text(1, 60, CLINIC_MESSAGES.roomName),
    seats: z
      .number({ error: CLINIC_MESSAGES.seats })
      .int({ error: CLINIC_MESSAGES.seats })
      .min(1, { error: CLINIC_MESSAGES.seats })
      .max(MAX_SEATS, { error: CLINIC_MESSAGES.seats }),
    hourlyPrice: price,
    shiftPrice: price,
    amenities: someOf(ROOM_AMENITIES),
    /** Shown to who looks for a room, once there is a search (SPEC-035). */
    listed: choice,
    outOfUse: choice,
  })
  .refine(({ hourlyPrice, shiftPrice }) => isGiven(hourlyPrice) || isGiven(shiftPrice), {
    error: CLINIC_MESSAGES.noPrice,
    path: ['hourlyPrice'],
    // Said along with what is wrong in the other fields
    when: ({ value }) => typeof value === 'object' && value !== null,
  })
export type RoomInput = z.input<typeof roomSchema>
export type RoomData = z.output<typeof roomSchema>

export interface Room extends RoomData {
  id: string
  /** In the order they were sent: the first is the main one (SPEC-036). */
  photos: Photo[]
}

export interface RoomList {
  /** Nothing can be registered before the place (AC-6). */
  hasPlace: boolean
  rooms: Room[]
}

export const renterSchema = z.object({
  name: text(3, 200, CLINIC_MESSAGES.renterName),
  crp: z
    .string({ error: CLINIC_MESSAGES.crp })
    .trim()
    .nullish()
    .transform((value) => value || null)
    .refine((value) => value === null || isCrp(value), { error: CLINIC_MESSAGES.crp }),
  phone: optionalPhone,
  email: optionalEmail,
  /** To see the own rentals (SPEC-035); left out, it stays as it is. */
  invite: z.boolean({ error: CLINIC_MESSAGES.choice }).optional(),
  /** Another link, which voids the one before (SPEC-035, AC-27). */
  resend: z.boolean({ error: CLINIC_MESSAGES.choice }).optional(),
}).refine(({ invite, email }) => !invite || isGiven(email), {
  error: CLINIC_MESSAGES.inviteEmail,
  path: ['email'],
  when: ({ value }) => typeof value === 'object' && value !== null,
})
export type RenterInput = z.input<typeof renterSchema>
export type RenterData = z.output<typeof renterSchema>

/** Who rents a room, as a record of the clinic: the person may have no account (AC-16, AC-17). */
export interface Renter extends Omit<RenterData, 'invite' | 'resend'> {
  id: string
  /** Only the record, invited to see the own rentals, or already seeing them (SPEC-035, AC-26 to AC-31). */
  access: 'record' | 'invited' | 'linked'
  /** Since when the own rentals are seen. */
  linkedAt: string | null
  /** Until when the link of the invitation may be used; null without one. */
  inviteUntil: string | null
}

/** Saved also when the invitation could not be sent (SPEC-035, AC-28). */
export interface RenterSaved extends Renter {
  inviteFailed?: true
}

export interface RenterList {
  renters: Renter[]
}

const byName = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

/** "Sala 2" before "Sala 10". */
export function inOrderOfName<Item extends { name: string }>(items: Item[]) {
  return [...items].sort((a, b) => byName.compare(searchKey(a.name), searchKey(b.name)))
}

export interface PlaceResponse {
  /** Null while not registered. */
  place: Place | null
  photos: Photo[]
}
