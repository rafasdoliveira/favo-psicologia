import type { Care, ContractVersion, GoalsVersion } from '@favo/shared'

/** Wednesday, 30/12/2026, 11:00 in Brasília. */
export const NOW = new Date('2026-12-30T14:00:00Z')

export const NEW_CARE: Care = {
  active: true,
  firstSession: null,
  contracts: [],
  goals: [],
  referrals: [],
  closings: [],
  missed: [],
  withoutNote: { total: 0, latest: null },
  due: { amount: '0.00', appointments: 0 },
}

export function contract(overrides: Partial<ContractVersion> = {}): ContractVersion {
  return {
    version: 1,
    form: 'written',
    date: '2026-03-09',
    fee: '180.00',
    frequency: 'weekly',
    modality: 'in_person',
    missedCharged: true,
    notice: '24 horas antes',
    other: null,
    savedAt: '2026-03-09T13:00:00.000Z',
    ...overrides,
  }
}

export function goals(overrides: Partial<GoalsVersion> = {}): GoalsVersion {
  return { version: 1, demand: 'Medo de dirigir.', goals: 'Dirigir no bairro.', reviewOn: null, savedAt: '2026-03-09T13:10:00.000Z', ...overrides }
}

/** Since March, with goals already reviewed. */
export const GOING_ON: Care = {
  ...NEW_CARE,
  firstSession: '2026-03-09T12:00:00.000Z',
  contracts: [contract()],
  goals: [goals(), goals({ version: 2, goals: 'Dirigir na estrada.', reviewOn: '2027-03-09', savedAt: '2026-09-09T13:00:00.000Z' })],
}

export function closedCare(overrides: Partial<Care> = {}): Care {
  return {
    ...GOING_ON,
    active: false,
    closings: [{ reason: 'goals_reached', date: '2026-12-30', summary: 'Dirige sozinha.', savedAt: '2026-12-30T14:00:00.000Z', resumedAt: null }],
    missed: [{ appointmentId: 's9', start: '2026-12-14T12:00:00.000Z', notified: false, charged: true }],
    due: { amount: '360.00', appointments: 2 },
    ...overrides,
  }
}
