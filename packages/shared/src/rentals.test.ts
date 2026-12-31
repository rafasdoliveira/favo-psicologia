import { describe, expect, it } from 'vitest'
import {
  amountOrigin,
  durationText,
  OWN_USE,
  proposedAmount,
  RENTAL_MESSAGES,
  rentalChangeSchema,
  rentalDates,
  rentalMonthQuerySchema,
  rentalSchema,
  shiftAt,
  takenText,
  totalAmount,
  typedAmount,
  validate,
} from './index.js'
import type { RentalTaken } from './index.js'

const RENTAL = { renterId: 'l1', roomId: 'r1', charge: 'hour', date: '2026-12-30', start: '14:00', end: '16:00', amount: '90' }
const PRICES = { hourlyPrice: '45.00', shiftPrice: '160.00' }

describe('rentals', () => {
  it.each([
    ['hour', 120, '90.00'],
    ['hour', 90, '67.50'],
    ['shift', 240, '160.00'],
  ] as const)('AC-7 · by the %s, %i minutes cost the price of the room', (charge, minutes, expected) => {
    // Act
    const amount = proposedAmount(PRICES, charge, minutes)

    // Assert
    expect(amount).toBe(expected)
  })

  it('AC-7 · half a cent is rounded up', () => {
    // Act
    const amount = proposedAmount({ hourlyPrice: '0.01', shiftPrice: null }, 'hour', 30)

    // Assert
    expect(amount).toBe('0.01')
  })

  it.each(['hour', 'shift'] as const)('AC-7 · without the price by the %s there is nothing to propose', (charge) => {
    // Act
    const amount = proposedAmount({ hourlyPrice: null, shiftPrice: null }, charge, 60)

    // Assert
    expect(amount).toBeNull()
  })

  it.each([
    ['90,00', '90.00'],
    ['1.234,5', '1234.50'],
    ['', null],
    ['noventa', null],
    ['100000', null],
  ])('AC-9 · "%s" typed as an amount is %s', (typed, expected) => {
    // Act
    const amount = typedAmount(typed)

    // Assert
    expect(amount).toBe(expected)
  })

  it('AC-8 · the dates of a series count the last one', () => {
    // Act
    const dates = rentalDates('2027-01-07', '2027-01-28')

    // Assert
    expect(dates).toEqual(['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28'])
  })

  it('AC-8 · a series is the amount times how many there are', () => {
    // Act
    const amount = totalAmount('160.00', 4)

    // Assert
    expect(amount).toBe('640.00')
  })

  it.each([
    ['one by the hour', '45.00', 'hour', 120, ['2026-12-30'], '2 horas a R$ 45,00.'],
    ['one by the shift', '160.00', 'shift', 240, ['2026-12-30'], '1 turno a R$ 160,00.'],
    ['a series by the hour', '45.00', 'hour', 60, ['2026-12-30', '2027-01-06'], '2 quartas, 1 hora a R$ 45,00.'],
    ['a series by the shift', '160.00', 'shift', 240, rentalDates('2027-01-07', '2027-01-28'), '4 quintas a R$ 160,00 por turno.'],
  ] as const)('AC-8 · says where the amount of %s comes from', (_, price, charge, minutes, dates, expected) => {
    // Act
    const text = amountOrigin(price, charge, minutes, [...dates])

    // Assert
    expect(text).toBe(expected)
  })

  it.each([
    [45, '45 minutos'],
    [60, '1 hora'],
    [90, '1 hora e 30 minutos'],
  ])('AC-7 · %i minutes are "%s"', (minutes, expected) => {
    // Act
    const text = durationText(minutes)

    // Assert
    expect(text).toBe(expected)
  })

  it('AC-8 · a shift gives its times', () => {
    // Act
    const result = validate(rentalSchema, { ...RENTAL, charge: 'shift', start: null, end: null, shift: 'morning' })

    // Assert
    expect(result).toMatchObject({ success: true, data: { start: '08:00', end: '12:00', amount: '90.00', repeatUntil: null } })
  })

  it('AC-10 · own use has no renter and no amount', () => {
    // Act
    const result = validate(rentalSchema, { ...RENTAL, renterId: OWN_USE })

    // Assert
    expect(result).toMatchObject({ success: true, data: { renterId: null, amount: null } })
  })

  it.each([
    ['nothing chosen', { renterId: '', roomId: '', charge: '', date: '2026-02-30' }, { renterId: RENTAL_MESSAGES.renter, roomId: RENTAL_MESSAGES.room, charge: RENTAL_MESSAGES.charge, date: RENTAL_MESSAGES.date }],
    ['no times', { start: null, end: '' }, { start: RENTAL_MESSAGES.time, end: RENTAL_MESSAGES.time }],
    ['an end at the start', { end: '14:00' }, { end: RENTAL_MESSAGES.end }],
    ['no shift', { charge: 'shift' }, { shift: RENTAL_MESSAGES.shift }],
    ['a last date before the first', { repeatUntil: '2026-12-23' }, { repeatUntil: RENTAL_MESSAGES.until }],
    ['an empty last date', { repeatUntil: '' }, { repeatUntil: RENTAL_MESSAGES.until }],
    ['more than one year', { repeatUntil: '2027-12-31' }, { repeatUntil: RENTAL_MESSAGES.until }],
    ['no amount', { amount: null }, { amount: RENTAL_MESSAGES.amount }],
    ['an amount too high', { amount: '100000' }, { amount: RENTAL_MESSAGES.amount }],
  ])('AC-11 · refuses %s', (_, changes, fields) => {
    // Act
    const result = validate(rentalSchema, { ...RENTAL, ...changes })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it('AC-11 · one year after the first is accepted', () => {
    // Act
    const result = validate(rentalSchema, { ...RENTAL, repeatUntil: '2027-12-30' })

    // Assert
    expect(result.success).toBe(true)
  })

  it.each([0, 1.5, undefined])('AC-23 · a change with the revision %s is refused', (revision) => {
    // Act
    const result = validate(rentalChangeSchema, { ...RENTAL, scope: 'this', revision })

    // Assert
    expect(result).toMatchObject({ success: false, fields: { revision: expect.any(String) } })
  })

  it.each([
    ['08:00', 'morning'],
    ['09:00', null],
  ])('AC-19 · the shift that starts at %s is %s', (start, expected) => {
    // Act
    const shift = shiftAt(start)

    // Assert
    expect(shift).toBe(expected)
  })

  it.each(['2026-13', 'x', undefined])('AC-31 · refuses the month %s', (month) => {
    // Act
    const result = validate(rentalMonthQuerySchema, { month })

    // Assert
    expect(result).toEqual({ success: false, fields: { month: RENTAL_MESSAGES.month } })
  })

  describe('a room already taken', () => {
    const TAKEN: RentalTaken['taken'] = {
      roomName: 'Sala 2',
      dates: 1,
      of: 1,
      clashes: [{ renterName: 'Caio Prates', start: '2026-12-30T17:00:00.000Z', end: '2026-12-30T21:00:00.000Z' }],
      more: 0,
      free: { id: 'r3', name: 'Sala 3' },
    }

    it('AC-12 · says who has it and which one is free', () => {
      // Act
      const text = takenText(TAKEN)

      // Assert
      expect(text).toEqual({ clashes: ['Caio Prates, das 14:00 às 18:00'], free: 'A Sala 3 está livre nesse horário.' })
    })

    it('AC-13 · says when no other room is free', () => {
      // Act
      const { free } = takenText({ ...TAKEN, free: null })

      // Assert
      expect(free).toBe('Nenhuma outra sala está livre nesse horário.')
    })

    it('AC-12 · of a room whose name is not "Sala", agrees with nothing', () => {
      // Act
      const { free } = takenText({ ...TAKEN, free: { id: 'r4', name: 'Consultório 1' } })

      // Assert
      expect([RENTAL_MESSAGES.taken('Consultório 1'), free, RENTAL_MESSAGES.use('Consultório 1')]).toEqual([
        'Consultório 1: horário ocupado',
        'Consultório 1: livre nesse horário.',
        'Usar Consultório 1',
      ])
    })

    it('AC-14 · of a series, says each date and how many more', () => {
      // Act
      const { clashes } = takenText({ ...TAKEN, dates: 8, of: 10, more: 3, clashes: [{ ...TAKEN.clashes[0], renterName: null }] })

      // Assert
      expect(clashes).toEqual(['30/12/2026: Uso próprio, das 14:00 às 18:00', 'e mais 3'])
    })
  })
})
