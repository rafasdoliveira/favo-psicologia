import type { AppointmentSummary, PatientList } from '@favo/shared'

export const MARIA_ID = '7d3f0c62-2a4b-4c1e-9a55-1f2d3c4b5a69'
export const PEDRO_ID = '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d'

export function appointment(start: string, overrides: Partial<AppointmentSummary> = {}): AppointmentSummary {
  const end = new Date(new Date(start).getTime() + 50 * 60_000).toISOString()
  return {
    id: `a-${start}`,
    patientId: MARIA_ID,
    patientName: 'Maria Oliveira',
    start,
    end,
    durationMinutes: 50,
    type: 'session',
    status: 'scheduled',
    seriesId: null,
    fee: null,
    paymentStatus: 'pending',
    paidOn: null,
    reminderAnswer: null,
    missed: null,
    needsNote: false,
    ...overrides,
  }
}

const summary = (id: string, name: string) => ({
  id,
  name,
  socialName: null,
  displayName: name,
  age: 35,
  phone: '11912345678',
  active: true,
  firstGuardian: null,
})

export const PATIENTS: PatientList = {
  patients: [summary(MARIA_ID, 'Maria Oliveira'), summary(PEDRO_ID, 'Pedro Reis')],
  total: 2,
  page: 1,
  size: 100,
}
