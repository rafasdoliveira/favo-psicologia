import type { Patient, PatientList, PatientSummary } from '@favo/shared'

export const adultSummary: PatientSummary = {
  id: 'p1',
  name: 'Maria Oliveira',
  socialName: null,
  displayName: 'Maria Oliveira',
  age: 35,
  phone: '11912345678',
  active: true,
  firstGuardian: null,
}

export const childSummary: PatientSummary = {
  id: 'p2',
  name: 'Lucas Lima',
  socialName: null,
  displayName: 'Lucas Lima',
  age: 9,
  phone: null,
  active: true,
  firstGuardian: { name: 'Paula Lima', phone: '1134567890' },
}

export function page(patients: PatientSummary[], total = patients.length, pageNumber = 1, size = 10): PatientList {
  return { patients, total, page: pageNumber, size }
}

export const child: Patient = {
  ...childSummary,
  birthDate: '2017-03-10',
  email: null,
  cpf: null,
  createdAt: '2026-12-14T15:00:00.000Z',
  remindersAcceptedAt: null,
  guardians: [
    { name: 'Paula Lima', relationship: 'Mãe', phone: '1134567890', email: null },
    { name: 'Carlos Lima', relationship: 'Pai', phone: '21987654321', email: 'carlos@exemplo.com' },
  ],
  firstAppointmentAt: null,
  nextAppointment: null,
}

export const adult: Patient = {
  ...adultSummary,
  name: 'Maria Oliveira',
  socialName: 'Mari',
  displayName: 'Mari',
  birthDate: '1991-05-20',
  email: 'maria@exemplo.com',
  cpf: '52998224725',
  createdAt: '2026-12-14T15:00:00.000Z',
  remindersAcceptedAt: null,
  guardians: [],
  firstAppointmentAt: null,
  nextAppointment: null,
}
