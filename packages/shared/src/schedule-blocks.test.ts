import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { APPOINTMENT_MESSAGES, saoPauloInstant } from './appointments.js'
import { validate } from './auth.js'
import { BLOCK_MESSAGES, blockedDayOf, blockPeriodText, blockSchema, isBlockedDay } from './schedule-blocks.js'
import type { BlockPeriod } from './schedule-blocks.js'

const VACATION: BlockPeriod = { from: '2026-12-31', to: '2027-01-08', startTime: null, endTime: null, weekly: false }
const LUNCH: BlockPeriod = { from: '2027-01-05', to: '2027-01-05', startTime: '12:00', endTime: '13:00', weekly: true }

function session(day: string, time: string, minutes = 50) {
  const start = saoPauloInstant(day, time)
  return [start, new Date(start.getTime() + minutes * 60_000)] as const
}

// SPEC-030 · Set the working hours and block the schedule
describe('schedule blocks', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T13:00:00Z') })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['2026-12-30', false],
    ['2026-12-31', true],
    ['2027-01-08', true],
    ['2027-01-09', false],
  ])('AC-13 · a vacation from 31/12 to 08/01 takes %s: %s', (day, blocked) => {
    // Act
    const result = isBlockedDay(VACATION, day)

    // Assert
    expect(result).toBe(blocked)
  })

  it.each([
    ['2026-12-29', false],
    ['2027-01-05', true],
    ['2027-01-06', false],
    ['2027-06-15', true],
  ])('AC-17 · a weekly block of Tuesday takes %s: %s', (day, blocked) => {
    // Act
    const result = isBlockedDay(LUNCH, day)

    // Assert
    expect(result).toBe(blocked)
  })

  it('AC-17 · a weekly block of a weekend takes its two days in the next weeks', () => {
    // Act
    const days = ['2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11'].filter((day) =>
      isBlockedDay({ ...VACATION, from: '2027-01-02', to: '2027-01-03', weekly: true }, day),
    )

    // Assert
    expect(days).toEqual(['2027-01-09', '2027-01-10'])
  })

  it.each([
    ['11:10', null],
    ['11:11', '2027-01-05'],
    ['12:20', '2027-01-05'],
    ['12:59', '2027-01-05'],
    ['13:00', null],
  ])('AC-14 · a session of 50 minutes at %s, with the block from 12:00 to 13:00, is on %s', (time, day) => {
    // Act
    const blocked = blockedDayOf(LUNCH, ...session('2027-01-05', time))

    // Assert
    expect(blocked).toBe(day)
  })

  it('AC-14 · a session of the evening before that goes into the blocked day is blocked by that day', () => {
    // Act
    const blocked = blockedDayOf(VACATION, ...session('2026-12-30', '23:30'))

    // Assert
    expect(blocked).toBe('2026-12-31')
  })

  it('AC-14 · a session ending at midnight does not touch the blocked day', () => {
    // Act
    const blocked = blockedDayOf(VACATION, ...session('2026-12-30', '23:10'))

    // Assert
    expect(blocked).toBeNull()
  })

  const INPUT = { ...VACATION, reason: 'vacation', sessions: null }

  it.each([
    [{ to: '2026-12-30' }, { to: BLOCK_MESSAGES.toBeforeFrom }],
    [{ from: '2026-12-01', to: '2026-12-29' }, { to: BLOCK_MESSAGES.over }],
    [{ to: '2028-01-02' }, { to: BLOCK_MESSAGES.tooLong }],
    [{ weekly: true }, { to: BLOCK_MESSAGES.weeklyTooLong }],
    [{ startTime: '12:00', endTime: '12:00' }, { endTime: BLOCK_MESSAGES.end }],
    [{ startTime: '12:00' }, { endTime: BLOCK_MESSAGES.end }],
    [{ endTime: '12:00' }, { startTime: BLOCK_MESSAGES.time }],
    [{ from: '2026-02-30' }, { from: APPOINTMENT_MESSAGES.date }],
    [{ reason: 'burnout' }, { reason: BLOCK_MESSAGES.reason }],
  ])('AC-11 · refuses %o', (change, fields) => {
    // Act
    const result = validate(blockSchema, { ...INPUT, ...change })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it.each([[{}], [{ to: '2027-12-31' }], [{ from: '2026-12-01', to: '2026-12-30' }], [{ ...LUNCH }], [{ from: '2026-12-02', to: '2026-12-08', weekly: true }]])(
    'AC-11 · accepts %o',
    (change) => {
      // Act
      const result = validate(blockSchema, { ...INPUT, ...change })

      // Assert
      expect(result.success).toBe(true)
    },
  )

  it.each([
    ['AC-8', 'vacation', 'cancel', 2, 'Férias bloqueadas. 2 atendimentos cancelados.'],
    ['AC-9', 'vacation', 'keep', 2, 'Férias bloqueadas. 2 atendimentos mantidos.'],
    ['AC-8', 'course', 'cancel', 1, 'Horário bloqueado. 1 atendimento cancelado.'],
    ['AC-7', 'other', null, 0, 'Horário bloqueado.'],
  ] as const)('%s · %s with %s of %d says "%s"', (_criterion, reason, action, count, text) => {
    // Act
    const message = BLOCK_MESSAGES.saved(reason, action, count)

    // Assert
    expect(message).toBe(text)
  })

  it.each([
    [VACATION, 'De 31/12/2026 a 08/01/2027'],
    [{ ...VACATION, to: '2026-12-31' }, '31/12/2026'],
    [LUNCH, 'Toda semana desde 05/01/2027'],
  ])('AC-13 · writes the period of %o', (block, text) => {
    // Act
    const period = blockPeriodText(block)

    // Assert
    expect(period).toBe(text)
  })

  it.each([
    [['2026-12-31'], 'A agenda está bloqueada em 31/12/2026.'],
    [['2026-12-31', '2027-01-07'], 'A agenda está bloqueada em 31/12/2026 e 07/01/2027.'],
    [
      ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'],
      'A agenda está bloqueada em 01/01/2027, 02/01/2027, 03/01/2027, 04/01/2027, 05/01/2027 e mais 2.',
    ],
  ])('AC-14 · says that %o are blocked', (days, text) => {
    // Act
    const message = APPOINTMENT_MESSAGES.blocked(days)

    // Assert
    expect(message).toBe(text)
  })
})
