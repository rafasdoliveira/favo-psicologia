import { describe, expect, it } from 'vitest'
import { CLINIC_MESSAGES, inOrderOfName, placeSchema, renterSchema, roomSchema, roomTitle, seatsText } from './clinics.js'
import { validate } from './index.js'

const PLACE = { name: 'Espaço Ipê', zipCode: '04000-000', number: 'S/N', street: 'Rua das Flores', district: 'Centro', city: 'São Paulo', state: 'SP', amenities: ['wifi'] }
const ROOM = { name: 'Sala 1', seats: 3, hourlyPrice: '45', shiftPrice: null, amenities: [], listed: true, outOfUse: false }

describe('clinics', () => {
  it.each(['04000000', '04000-000'])('AC-5 · the CEP %s is kept with digits only', (zipCode) => {
    // Act
    const result = validate(placeSchema, { ...PLACE, zipCode })

    // Assert
    expect(result).toMatchObject({ success: true, data: { zipCode: '04000000' } })
  })

  it.each([
    [1, 'até 1'],
    [4, 'até 4'],
    [5, 'grupo, até 5'],
    [10, 'grupo, até 10'],
  ])('AC-9 · a room for %i is "%s"', (seats, text) => {
    // Act
    const result = seatsText(seats)

    // Assert
    expect(result).toBe(text)
  })

  it('AC-10 · a room without any price is refused', () => {
    // Act
    const result = validate(roomSchema, { ...ROOM, hourlyPrice: null })

    // Assert
    expect(result).toMatchObject({ success: false, fields: { hourlyPrice: CLINIC_MESSAGES.noPrice } })
  })

  it.each(['0', '0.00', '100000', '45.001'])('AC-14 · the price %s is refused', (hourlyPrice) => {
    // Act
    const result = validate(roomSchema, { ...ROOM, hourlyPrice })

    // Assert
    expect(result).toMatchObject({ success: false, fields: { hourlyPrice: CLINIC_MESSAGES.price } })
  })

  it.each([0, 101, 2.5, null])('AC-14 · a room for %s people is refused', (seats) => {
    // Act
    const result = validate(roomSchema, { ...ROOM, seats })

    // Assert
    expect(result).toMatchObject({ success: false, fields: { seats: CLINIC_MESSAGES.seats } })
  })

  it.each(['listed', 'outOfUse'])('AC-14 · a room without %s is refused, and not changed by a default', (field) => {
    // Act
    const result = validate(roomSchema, { ...ROOM, [field]: undefined })

    // Assert
    expect(result).toMatchObject({ success: false, fields: { [field]: CLINIC_MESSAGES.choice } })
  })

  it('AC-17 · a renter needs only the name', () => {
    // Act
    const result = validate(renterSchema, { name: ' Lucas Prado ', crp: '', phone: '', email: '' })

    // Assert
    expect(result).toEqual({ success: true, data: { name: 'Lucas Prado', crp: null, phone: null, email: null } })
  })

  it('"Sala 2" comes before "Sala 10"', () => {
    // Arrange
    const rooms = ['Sala 10', 'ápice', 'Sala 2'].map((name) => ({ name }))

    // Act
    const result = inOrderOfName(rooms)

    // Assert
    expect(result.map(({ name }) => name)).toEqual(['ápice', 'Sala 2', 'Sala 10'])
  })

  it.each([
    [1, 'Sala 1, até 1 pessoa'],
    [3, 'Sala 1, até 3 pessoas'],
    [10, 'Sala 1, grupo, até 10'],
  ])('SPEC-034 AC-1 · a room for %i is titled "%s"', (seats, expected) => {
    // Act
    const title = roomTitle({ name: 'Sala 1', seats })

    // Assert
    expect(title).toBe(expected)
  })
})
