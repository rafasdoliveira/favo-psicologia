import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CARE_MESSAGES, closingSchema, contractSchema, contractStep, contractSummary, currentClosing, goalsSchema, missedSchema, referralSchema, referralTitle } from './care.js'
import type { CareClosing, ContractData } from './care.js'
import { validate } from './auth.js'

const CONTRACT: ContractData = {
  version: 0,
  form: 'written',
  date: '2026-12-30',
  fee: '180.00',
  frequency: 'weekly',
  modality: 'in_person',
  missedCharged: true,
  notice: '24 horas antes',
  other: null,
}
const REFERRAL = {
  id: '3f0c9a52-6f0e-4b69-9a51-0d9f5c1a7e10',
  area: 'psychiatry',
  date: '2026-12-30',
  professional: '',
  reason: 'Avaliar o sono.',
  continues: true,
}
const CLOSING = { reason: 'goals_reached', date: '2026-12-30', summary: 'Objetivos alcançados.', cancelUpcoming: true }

describe('SPEC-025 · data of the care', () => {
  beforeEach(() => {
    // 23:30 of 30/12/2026 in Brasília, already the 31st in UTC
    vi.useFakeTimers({ now: new Date('2026-12-31T02:30:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('AC-2 · accepts a contract and leaves what was not filled in as null', () => {
    // Act
    const result = validate(contractSchema, { ...CONTRACT, fee: '180', notice: '  ', other: undefined })

    // Assert
    expect(result).toEqual({ success: true, data: { ...CONTRACT, notice: null } })
  })

  it.each([
    ['of tomorrow in Brasília', { date: '2026-12-31' }, { date: CARE_MESSAGES.date }],
    ['with a notice too long', { notice: 'a'.repeat(101) }, { notice: CARE_MESSAGES.notice }],
    ['without the choice of the missed session', { missedCharged: null }, { missedCharged: CARE_MESSAGES.choice }],
  ])('AC-4 · refuses a contract %s', (_, changes, fields) => {
    // Act
    const result = validate(contractSchema, { ...CONTRACT, ...changes })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it.each([
    ['empty', '', null],
    ['absent', undefined, null],
    ['to come', '2027-06-30', '2027-06-30'],
  ])('AC-3 · accepts a date to review %s', (_, reviewOn, expected) => {
    // Act
    const result = validate(goalsSchema, { version: 0, demand: ' Medo. ', goals: 'Dirigir.', reviewOn })

    // Assert
    expect(result).toEqual({ success: true, data: { version: 0, demand: 'Medo.', goals: 'Dirigir.', reviewOn: expected } })
  })

  it('AC-4 · says what is missing in the goals', () => {
    // Act
    const result = validate(goalsSchema, { version: 0, demand: ' ', goals: 'a'.repeat(5_001), reviewOn: '2027-02-30' })

    // Assert
    expect(result).toEqual({
      success: false,
      fields: { demand: CARE_MESSAGES.demand, goals: CARE_MESSAGES.textLimit, reviewOn: CARE_MESSAGES.reviewOn },
    })
  })

  it.each([
    ['a reason', { reason: '' }, { reason: CARE_MESSAGES.referralReason }],
    ['an area of the list', { area: 'magic' }, { area: CARE_MESSAGES.choice }],
    ['a date up to today', { date: '2026-12-31' }, { date: CARE_MESSAGES.date }],
  ])('AC-16 · a referral needs %s', (_, changes, fields) => {
    // Act
    const result = validate(referralSchema, { ...REFERRAL, ...changes })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it.each([
    ['a reason', { reason: undefined }, { reason: CARE_MESSAGES.choice }],
    ['a summary', { summary: ' ' }, { summary: CARE_MESSAGES.summary }],
  ])('AC-18 · a closing needs %s', (_, changes, fields) => {
    // Act
    const result = validate(closingSchema, { ...CLOSING, ...changes })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it('AC-14 · a missed session needs the two choices', () => {
    // Act
    const result = validate(missedSchema, { notified: 'yes' })

    // Assert
    expect(result).toEqual({ success: false, fields: { notified: CARE_MESSAGES.choice, charge: CARE_MESSAGES.choice } })
  })
})

describe('SPEC-025 · texts of the care', () => {
  it.each<[Partial<ContractData>, string]>([
    [{}, 'Escrito. Sessões semanais e presenciais, R$ 180,00.'],
    [{ form: 'verbal', frequency: 'twice_weekly', modality: 'online' }, 'Verbal. Sessões duas vezes por semana, online, R$ 180,00.'],
    [{ frequency: 'monthly', modality: 'hybrid' }, 'Escrito. Sessões mensais, presenciais e online, R$ 180,00.'],
  ])('AC-6 · sums up the contract %j', (changes, expected) => {
    // Act
    const result = contractSummary({ ...CONTRACT, ...changes })

    // Assert
    expect(result.replaceAll(' ', ' ')).toBe(expected)
  })

  it('AC-2 · writes the step of the contract', () => {
    // Act
    const result = contractStep(CONTRACT)

    // Assert
    expect(result.replaceAll(' ', ' ')).toBe('Escrito, 30/12/2026. R$ 180,00 por sessão, semanal.')
  })

  it.each([
    ['psychiatry', 'Encaminhamento para psiquiatria'],
    ['other', 'Encaminhamento para outra área'],
  ] as const)('AC-16 · names a referral to %s', (area, expected) => {
    // Act
    const result = referralTitle({ area })

    // Assert
    expect(result).toBe(expected)
  })

  it.each([
    [true, 'No contrato, a falta sem aviso é cobrada.'],
    [false, 'No contrato, a falta sem aviso não é cobrada.'],
  ])('AC-10 · says whether the contract charges a miss: %s', (charged, expected) => {
    // Act
    const result = CARE_MESSAGES.contractOnMissed(charged)

    // Assert
    expect(result).toBe(expected)
  })

  it('AC-20 · a closing already resumed is not in force', () => {
    // Arrange
    const closing: CareClosing = { reason: 'other', date: '2026-12-30', summary: 'Fim.', savedAt: '2026-12-30T12:00:00Z', resumedAt: null }

    // Act
    const results = [[closing], [closing, { ...closing, resumedAt: '2026-12-30T13:00:00Z' }], []].map(currentClosing)

    // Assert
    expect(results).toEqual([closing, undefined, undefined])
  })
})
