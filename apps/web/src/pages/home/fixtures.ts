import type { Home } from '@favo/shared'

/** Wednesday, 30/12/2026, 11:00 in Brasília. */
export const NOW = new Date('2026-12-30T14:00:00Z')

export const NOTHING: Home = {
  next: null,
  today: [],
  month: { appointments: 0, done: 0, upcoming: 0, received: '0.00', paid: 0 },
  due: { amount: '0.00', appointments: 0, patients: 0, first: [] },
  patients: { active: 0, incompleteAnamneses: 0 },
  notes: { total: 0, first: [] },
  reviews: { total: 0, first: [] },
}

export const BUSY: Home = {
  next: {
    appointmentId: 's3',
    patientId: 'p3',
    patientName: 'Lívia Barreto',
    start: '2026-12-30T17:00:00.000Z',
    age: 10,
    guardian: { name: 'Paula Lima', relationship: 'Mãe' },
  },
  today: [
    { id: 's1', patientName: 'Otávio Lins', start: '2026-12-30T11:00:00.000Z' },
    { id: 's3', patientName: 'Lívia Barreto', start: '2026-12-30T17:00:00.000Z' },
  ],
  month: { appointments: 35, done: 31, upcoming: 4, received: '5040.00', paid: 27 },
  due: {
    amount: '720.00',
    appointments: 4,
    patients: 3,
    first: [
      { patientId: 'p5', patientName: 'Marina Duarte', amount: '360.00' },
      { patientId: 'p6', patientName: 'Theo Albuquerque', amount: '180.00' },
      { patientId: 'p7', patientName: 'Camila Reis', amount: '180.00' },
    ],
  },
  patients: { active: 24, incompleteAnamneses: 1 },
  notes: {
    total: 2,
    first: [
      { appointmentId: 's1', patientId: 'p1', patientName: 'Otávio Lins', start: '2026-12-30T11:00:00.000Z' },
      { appointmentId: 's9', patientId: 'p9', patientName: 'João Pedro Nunes', start: '2026-12-29T13:00:00.000Z' },
    ],
  },
  reviews: { total: 1, first: [{ patientId: 'p5', patientName: 'Marina Duarte', reviewOn: '2026-12-28' }] },
}
