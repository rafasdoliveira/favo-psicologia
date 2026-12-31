import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  aboutRoom,
  acceptText,
  addressText,
  CLINIC_MESSAGES,
  elsewhereText,
  firstDateOf,
  foundText,
  freeDays,
  freeDayText,
  freePeriod,
  freeText,
  notFoundText,
  pricesText,
  renterSchema,
  requestAcceptSchema,
  requestedText,
  ROOM_MESSAGES,
  roomRequestSchema,
  roomSearchQuerySchema,
  samePlace,
  SHIFTS,
  validate,
} from './index.js'

const WEDNESDAY = '2026-12-30'
const REQUEST = { weekday: 4, shift: 'morning', startsOn: '2027-01-07', phone: '(11) 91234-1106', message: '' }
/** Of a day in Brasília. */
const taken = (date: string, start: string, end: string) => ({ start: `${date}T${start}:00-03:00`, end: `${date}T${end}:00-03:00` })
const fieldsOf = (result: { success: boolean; fields?: object }) => (result.success ? {} : result.fields)

describe('rooms', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T14:00:00Z') })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('AC-6 · looks at the next 4 dates of each weekday, from tomorrow on', () => {
    // Act
    const period = freePeriod(WEDNESDAY)

    // Assert
    expect(period).toEqual({ from: '2026-12-31', to: '2027-01-27' })
  })

  it('AC-5 · a room without rentals is free every day, from the one of tomorrow on', () => {
    // Act
    const free = freeDays([], WEDNESDAY)

    // Assert
    expect(free.map(({ weekday }) => weekday)).toEqual([4, 5, 6, 7, 1, 2, 3])
    expect(free.every(({ shifts }) => shifts.length === 3)).toBe(true)
  })

  it.each([
    ['30 minutes of the morning', '11:30', '12:00', ['afternoon', 'evening']],
    ['lunch time, between two shifts', '12:00', '14:00', ['morning', 'afternoon', 'evening']],
    ['the end of a shift and the start of the next', '17:30', '18:30', ['morning']],
    ['until midnight', '20:00', '23:30', ['morning', 'afternoon']],
  ])('AC-6 · a rental of %s', (_, start, end, shifts) => {
    // Act
    const free = freeDays([taken('2026-12-31', start, end)], WEDNESDAY)

    // Assert
    expect(free.find(({ weekday }) => weekday === 4)?.shifts).toEqual(shifts)
  })

  it('AC-6 · a day all taken is left out', () => {
    // Act
    const free = freeDays([taken('2026-12-31', '08:00', '22:00')], WEDNESDAY)

    // Assert
    expect(free.map(({ weekday }) => weekday)).not.toContain(4)
  })

  it.each([
    [['morning'], 'quinta de manhã'],
    [['morning', 'evening'], 'quinta de manhã e à noite'],
    [[...SHIFTS], 'quinta o dia todo'],
  ] as const)('AC-5 · %s is said as "%s"', (shifts, expected) => {
    // Act
    const text = freeDayText({ weekday: 4, shifts: [...shifts] })

    // Assert
    expect(text).toBe(expected)
  })

  it.each([
    ['some shifts', [{ weekday: 4, shifts: ['morning' as const] }, { weekday: 5, shifts: [...SHIFTS] }], 'Livre: quinta de manhã, sexta o dia todo.'],
    ['none', [], 'Sem turno livre nas próximas 4 semanas.'],
    ['every weekday, one of them in part,', [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, shifts: weekday === 5 ? ['morning' as const] : [...SHIFTS] })), 'Livre: sexta de manhã, nos outros dias o dia todo.'],
    ['every one', [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, shifts: [...SHIFTS] })), 'Livre: todos os dias, o dia todo.'],
  ])('AC-10 · a room with %s free', (_, free, expected) => {
    // Act
    const text = freeText(free)

    // Assert
    expect(text).toBe(expected)
  })

  it('AC-3 · two spellings of a neighbourhood are the same place', () => {
    // Act
    const same = samePlace('Vila Mariana', 'vila  mariana')

    // Assert
    expect(same).toBe(true)
  })

  it('AC-2 · a filter that is not one is left out', () => {
    // Act
    const result = validate(roomSearchQuerySchema, { city: ' São Paulo ', weekday: '9', shift: 'dawn' })

    // Assert
    expect(result).toMatchObject({ success: true, data: { city: 'São Paulo', state: null, neighbourhood: null, weekday: null, shift: null, page: 1 } })
  })

  it.each([
    [{ hourlyPrice: '45.00', shiftPrice: '150.00' }, 'R$ 45,00 por hora, R$ 150,00 por turno'],
    [{ hourlyPrice: null, shiftPrice: '150.00' }, 'R$ 150,00 por turno'],
  ])('AC-1 · the prices of %o', (prices, expected) => {
    // Act
    const text = pricesText(prices)

    // Assert
    expect(text.replace(/\u00a0/g, ' ')).toBe(expected)
  })

  it('AC-10 · the address has the city only in the page of the room', () => {
    // Arrange
    const place = { street: 'Rua Exemplo', number: '120', district: 'Pinheiros' }

    // Act
    const texts = [addressText(place), addressText({ ...place, city: 'São Paulo' })]

    // Assert
    expect(texts).toEqual(['Rua Exemplo, 120, Pinheiros', 'Rua Exemplo, 120, Pinheiros, São Paulo'])
  })

  it.each([
    [{ seats: 3, amenities: ['soundproofing'], placeAmenities: ['reception', 'wifi', 'accessible_entrance'] }, 'Sala para até 3 pessoas, com isolamento acústico. O local tem recepção, Wi-Fi e entrada acessível.'],
    [{ seats: 1, amenities: [], placeAmenities: [] }, 'Sala para 1 pessoa.'],
  ] as const)('AC-10 · says only what the room has', (room, expected) => {
    // Act
    const text = aboutRoom({ seats: room.seats, amenities: [...room.amenities], placeAmenities: [...room.placeAmenities] })

    // Assert
    expect(text).toBe(expected)
  })

  it.each([
    [1, '1 sala em Pinheiros'],
    [3, '3 salas em Pinheiros'],
  ])('AC-1 · %i found', (count, expected) => {
    // Act
    const text = foundText(count, 'Pinheiros')

    // Assert
    expect(text).toBe(expected)
  })

  it.each([
    [4, null, 'Nenhuma sala em Butantã na quinta', 'Há 3 salas em Pinheiros, no mesmo dia.'],
    [6, 'afternoon', 'Nenhuma sala em Butantã no sábado à tarde', 'Há 3 salas em Pinheiros, no mesmo dia e turno.'],
    [null, null, 'Nenhuma sala em Butantã', 'Há 3 salas em Pinheiros.'],
  ] as const)('AC-7 · none on the weekday %s and shift %s', (weekday, shift, title, other) => {
    // Act
    const texts = [notFoundText('Butantã', { weekday, shift }), elsewhereText({ neighbourhood: 'Pinheiros', rooms: 3 }, { weekday, shift })]

    // Assert
    expect(texts).toEqual([title, other])
  })

  it.each([
    [{ weekday: 4, startsOn: '2027-01-07' }, '2027-01-07'],
    [{ weekday: 4, startsOn: '2027-01-08' }, '2027-01-14'],
    [{ weekday: null, startsOn: '2027-01-08' }, '2027-01-08'],
  ])('AC-19 · the first date of %o', (asked, expected) => {
    // Act
    const first = firstDateOf(asked)

    // Assert
    expect(first).toBe(expected)
  })

  it.each([
    [{ weekday: 4, shift: 'morning', startsOn: '2027-01-07' }, 'Toda quinta de manhã, desde 07/01/2027'],
    [{ weekday: 7, shift: 'afternoon', startsOn: '2027-01-10' }, 'Todo domingo à tarde, desde 10/01/2027'],
    [{ weekday: null, shift: 'evening', startsOn: '2027-01-08' }, 'Sexta, 08/01/2027, à noite'],
  ] as const)('AC-18 · what is asked for: %o', (asked, expected) => {
    // Act
    const text = requestedText(asked)

    // Assert
    expect(text).toBe(expected)
  })

  it('AC-17 · a request keeps only its own fields', () => {
    // Act
    const result = validate(roomRequestSchema, { ...REQUEST, name: 'Outra Pessoa', crp: '06/999999', accountId: 'a2' })

    // Assert
    expect(result).toEqual({ success: true, data: { weekday: 4, shift: 'morning', startsOn: '2027-01-07', phone: '11912341106', message: null } })
  })

  it.each([
    ['weekday', 8, ROOM_MESSAGES.weekday],
    ['weekday', undefined, ROOM_MESSAGES.weekday],
    ['shift', '', ROOM_MESSAGES.shift],
    ['startsOn', '2026-12-29', ROOM_MESSAGES.startsOn],
    ['startsOn', '2027-12-31', ROOM_MESSAGES.startsOn],
    ['startsOn', '2027-02-30', ROOM_MESSAGES.startsOn],
    ['phone', '', ROOM_MESSAGES.phone],
    ['message', 'a'.repeat(501), ROOM_MESSAGES.message],
  ])('AC-16 · refuses %s = %s', (field, value, message) => {
    // Act
    const result = validate(roomRequestSchema, { ...REQUEST, [field]: value })

    // Assert
    expect(fieldsOf(result)).toEqual({ [field]: message })
  })

  it('AC-19 · accepting asks for the amount, as any rental', () => {
    // Act
    const result = validate(requestAcceptSchema, { roomId: 'r1', charge: 'shift', shift: 'morning', date: '2027-01-07', amount: null, renterId: 'own' })

    // Assert
    expect(Object.keys(fieldsOf(result) ?? {})).toEqual(['amount'])
  })

  it.each([
    ['no', 'Marcos entra na sua lista de locatários e passa a ver as próprias locações.'],
    ['record', 'Marcos já está na sua lista e passa a ver também as locações anteriores.'],
    ['linked', 'Marcos já está na sua lista e vê as próprias locações.'],
  ] as const)('AC-22 · says what accepting does, known = %s', (known, expected) => {
    // Act
    const text = acceptText({ name: 'Marcos Vidal', known })

    // Assert
    expect(text).toBe(expected)
  })

  it('AC-26 · the invitation needs an e-mail', () => {
    // Act
    const result = validate(renterSchema, { name: 'Bianca Torres', invite: true })

    // Assert
    expect(fieldsOf(result)).toEqual({ email: CLINIC_MESSAGES.inviteEmail })
  })
})
