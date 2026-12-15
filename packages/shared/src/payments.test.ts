import { afterEach, describe, expect, it, vi } from 'vitest'
import { appointmentSchema } from './appointments.js'
import { validate } from './auth.js'
import { formatAmount, isCharged, parseFee, typedFee } from './money.js'
import { feeChangeSchema, PAYMENT_MESSAGES, paymentSchema } from './payments.js'

// SPEC-007 · Set the fee and record the payment of an appointment
describe('fee', () => {
  it.each([
    ['180', '180.00'],
    ['180,5', '180.50'],
    ['180,00', '180.00'],
    ['1.234,56', '1234.56'],
    ['1.234', '1234.00'],
    ['0,00', '0.00'],
    ['99.999,99', '99999.99'],
  ])('AC-1 · reads "%s" as %s', (typed, fee) => {
    // Act
    const result = validate(feeChangeSchema, { fee: parseFee(typed), scope: 'this' })

    // Assert
    expect(result).toEqual({ success: true, data: { fee, scope: 'this' } })
  })

  it.each([['-10'], ['100.000'], ['99999,995'], ['180,505'], ['abc'], ['1.23,45'], ['1,2,3'], ['1e3'], ['0.500'], ['00.180']])('AC-16 · refuses "%s"', (typed) => {
    // Act
    const result = validate(feeChangeSchema, { fee: parseFee(typed), scope: 'this' })

    // Assert
    expect(result).toEqual({ success: false, fields: { fee: PAYMENT_MESSAGES.fee } })
  })

  it.each([[180], [undefined]])('AC-16 · refuses the fee %s in a change', (fee) => {
    // Act
    const result = validate(feeChangeSchema, { fee, scope: 'this' })

    // Assert
    expect(result).toEqual({ success: false, fields: { fee: PAYMENT_MESSAGES.fee } })
  })

  it('AC-3 · a new appointment may come without a fee', () => {
    // Act
    const result = validate(appointmentSchema, { patientId: 'p', date: '2026-12-16', time: '14:00', fee: parseFee(' ') })

    // Assert
    expect(result).toMatchObject({ success: true, data: { fee: null } })
  })

  it.each([
    ['180.00', 'R$ 180,00'],
    ['1234.50', 'R$ 1.234,50'],
    ['99999.99', 'R$ 99.999,99'],
  ])('AC-1 · shows %s as "%s"', (fee, shown) => {
    // Act
    const text = formatAmount(fee)

    // Assert
    expect(text).toBe(shown)
  })

  it('AC-4 · the fee to edit is read back as the same amount', () => {
    // Act
    const typed = typedFee('1234.50')

    // Assert
    expect([typed, parseFee(typed)]).toEqual(['1.234,50', '1234.50'])
  })

  it.each([
    [null, false],
    ['0.00', false],
    ['0.01', true],
  ])('AC-13 · the fee %s is charged: %s', (fee, charged) => {
    // Act
    const result = isCharged(fee)

    // Assert
    expect(result).toBe(charged)
  })
})

describe('payment date', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('AC-18 · "today" is the day in Brasília: late at night there, the next day is refused', () => {
    // Arrange
    vi.useFakeTimers({ now: new Date('2026-12-16T01:00:00Z') })

    // Act
    const results = ['2026-12-15', '2026-12-16'].map((paidOn) => validate(paymentSchema, { paidOn }).success)

    // Assert
    expect(results).toEqual([true, false])
  })

  it.each([[''], ['2026-02-30'], ['0202-12-16'], [undefined], [20261215]])('AC-17 · refuses the date %s', (paidOn) => {
    // Act
    const result = validate(paymentSchema, { paidOn })

    // Assert
    expect(result).toEqual({ success: false, fields: { paidOn: PAYMENT_MESSAGES.paidOn } })
  })
})
