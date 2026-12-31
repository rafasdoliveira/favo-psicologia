import type { BillingAppointment, BillingList, BillingSummary } from '@favo/shared'

export const NO_TOTALS: BillingSummary = { received: '0.00', due: '0.00', upcoming: '0.00', counts: { received: 0, due: 0, upcoming: 0 }, appointments: 0, withoutFee: 0 }

/** The month of AC-1. */
export const DECEMBER: BillingSummary = { received: '330.50', due: '200.00', upcoming: '200.00', counts: { received: 2, due: 1, upcoming: 1 }, appointments: 4, withoutFee: 0 }

export function billed(start: string, overrides: Partial<BillingAppointment> = {}): BillingAppointment {
  return {
    id: `b-${start}`,
    patientName: 'Maria Oliveira',
    start,
    end: new Date(new Date(start).getTime() + 50 * 60_000).toISOString(),
    fee: '200.00',
    situation: 'due',
    ...overrides,
  }
}

export function billingList(appointments: BillingAppointment[] = [], overrides: Partial<BillingList> = {}): BillingList {
  return { appointments, total: appointments.length, page: 1, size: 10, ...overrides }
}
