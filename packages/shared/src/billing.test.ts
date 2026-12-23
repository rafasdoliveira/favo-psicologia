import { describe, expect, it } from 'vitest'
import { APPOINTMENT_MESSAGES } from './appointments.js'
import { validate } from './auth.js'
import { BILLING_MESSAGES, billingListQuerySchema, billingSummaryQuerySchema, monthPeriod } from './billing.js'

// SPEC-008 · See what was received and what is owed
describe('billing', () => {
  it.each([
    ['2026-12', '2026-12-01', '2026-12-31'],
    ['2028-02', '2028-02-01', '2028-02-29'],
  ])('AC-2 · the month %s goes from %s to %s', (month, from, to) => {
    // Act
    const period = monthPeriod(month)

    // Assert
    expect(period).toEqual({ from, to })
  })

  it.each([
    [{ from: '2026-12-01', to: '2026-12-01' }],
    [{ from: '2026-01-01', to: '2027-01-01' }],
    [{ patientId: 'p1' }],
  ])('AC-18 · accepts the period %o', (query) => {
    // Act
    const result = validate(billingSummaryQuerySchema, query)

    // Assert
    expect(result).toMatchObject({ success: true, data: query })
  })

  it.each([
    [{}, 'to', BILLING_MESSAGES.period],
    [{ from: '2026-12-01' }, 'to', BILLING_MESSAGES.period],
    [{ to: '2026-12-01', patientId: 'p1' }, 'to', BILLING_MESSAGES.period],
    [{ from: '2026-12-02', to: '2026-12-01' }, 'to', BILLING_MESSAGES.period],
    [{ from: '2026-01-01', to: '2027-01-02' }, 'to', BILLING_MESSAGES.period],
    [{ from: '2026-02-30', to: '2026-12-01' }, 'from', APPOINTMENT_MESSAGES.date],
    [{ from: '2026-12-01', to: '' }, 'to', APPOINTMENT_MESSAGES.date],
    [{ from: ['2026-12-01', '2026-12-02'], to: '2026-12-03' }, 'from', APPOINTMENT_MESSAGES.date],
  ])('AC-18 · refuses the period %o', (query, field, message) => {
    // Act
    const result = validate(billingSummaryQuerySchema, query)

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })

  it('AC-18 · refuses an unknown situation', () => {
    // Act
    const result = validate(billingListQuerySchema, { from: '2026-12-01', to: '2026-12-31', situation: 'pending' })

    // Assert
    expect(result).toEqual({ success: false, fields: { situation: BILLING_MESSAGES.situation } })
  })

  it('AC-11 · the list has 10 per page when the size is not sent (#125)', () => {
    // Act
    const result = validate(billingListQuerySchema, { from: '2026-12-01', to: '2026-12-31' })

    // Assert
    expect(result).toMatchObject({ success: true, data: { page: 1, size: 10 } })
  })
})
