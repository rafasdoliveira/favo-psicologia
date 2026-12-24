import { afterEach, describe, expect, it, vi } from 'vitest'
import { validate } from './auth.js'
import {
  APPOINTMENT_MESSAGES,
  appointmentChangeSchema,
  appointmentListQuerySchema,
  appointmentSchema,
  saoPauloInstant,
  saoPauloParts,
  seriesDates,
  shiftLike,
  weekDays,
} from './appointments.js'

const PATIENT_ID = '7d3f0c62-2a4b-4c1e-9a55-1f2d3c4b5a69'
const ONE = { patientId: PATIENT_ID, date: '2026-12-16', time: '14:00' }

describe('appointmentSchema', () => {
  it('AC-1 · fills in 50 minutes and the type "Atendimento" when they are not changed', () => {
    // Act
    const result = validate(appointmentSchema, ONE)

    // Assert
    expect(result).toEqual({
      success: true,
      data: { ...ONE, durationMinutes: 50, type: 'session', notes: null, fee: null, repeat: null, allowOverlap: false },
    })
  })

  it.each([
    [{ patientId: '' }, 'patientId', APPOINTMENT_MESSAGES.patient],
    [{ date: '2026-02-30' }, 'date', APPOINTMENT_MESSAGES.date],
    [{ time: '24:00' }, 'time', APPOINTMENT_MESSAGES.time],
    [{ time: '9:00' }, 'time', APPOINTMENT_MESSAGES.time],
    [{ durationMinutes: 9 }, 'durationMinutes', APPOINTMENT_MESSAGES.duration],
    [{ durationMinutes: 481 }, 'durationMinutes', APPOINTMENT_MESSAGES.duration],
    [{ durationMinutes: 50.5 }, 'durationMinutes', APPOINTMENT_MESSAGES.duration],
    [{ type: 'lecture' }, 'type', APPOINTMENT_MESSAGES.type],
    [{ notes: 'a'.repeat(2001) }, 'notes', APPOINTMENT_MESSAGES.notes],
  ])('AC-18 · refuses %o with the message of the field', (change, field, message) => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, ...change })

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })

  it('AC-18 · accepts notes of 2,000 characters and a past date', () => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, date: '2020-01-06', notes: 'a'.repeat(2000) })

    // Assert
    expect(result.success).toBe(true)
  })

  it('AC-22 · drops an account id, a series id and a status sent in the body', () => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, accountId: 'x', seriesId: 'y', status: 'cancelled' })

    // Assert
    expect(result.success && Object.keys(result.data).sort()).toEqual(
      ['allowOverlap', 'date', 'durationMinutes', 'fee', 'notes', 'patientId', 'repeat', 'time', 'type'],
    )
  })

  it.each([
    [{ frequency: 'weekly', count: 105 }, 'repeat.count', APPOINTMENT_MESSAGES.count],
    [{ frequency: 'weekly', count: 1 }, 'repeat.count', APPOINTMENT_MESSAGES.count],
    [{ frequency: 'weekly', until: '2027-12-17' }, 'repeat.until', APPOINTMENT_MESSAGES.until],
    [{ frequency: 'weekly', until: '2026-12-16' }, 'repeat.until', APPOINTMENT_MESSAGES.until],
    [{ frequency: 'daily', until: '2027-06-01' }, 'repeat.until', APPOINTMENT_MESSAGES.count],
    [{ frequency: 'yearly', count: 4 }, 'repeat.frequency', APPOINTMENT_MESSAGES.frequency],
    [{ frequency: 'weekly' }, 'repeat.count', APPOINTMENT_MESSAGES.count],
  ])('AC-6 · refuses the series %o', (repeat, field, message) => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, repeat })

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })

  it.each([
    [{ frequency: 'weekly', count: 54 }],
    [{ frequency: 'monthly', count: 14 }],
  ])('AC-6 · refuses %o, which ends more than one year after the first session', (repeat) => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, repeat })

    // Assert
    expect(result).toEqual({ success: false, fields: { 'repeat.count': APPOINTMENT_MESSAGES.until } })
  })

  it.each([[undefined], [5], ['abc']])('AC-18 · a series with the date %s answers only the date message', (date) => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, date, repeat: { frequency: 'weekly', until: '2027-01-13' } })

    // Assert
    expect(result).toEqual({ success: false, fields: { date: APPOINTMENT_MESSAGES.date } })
  })

  it.each([['semanal'], [null]])('AC-6 · refuses a series sent as %s with the frequency message in Portuguese', (repeat) => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, repeat: repeat === null ? 7 : repeat })

    // Assert
    expect(result).toEqual({ success: false, fields: { repeat: APPOINTMENT_MESSAGES.frequency } })
  })

  it('AC-6 · accepts 53 weekly sessions, the last 364 days after the first', () => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, repeat: { frequency: 'weekly', count: 53 } })

    // Assert
    expect(result.success).toBe(true)
  })

  it('AC-6 · accepts a series ending exactly one year after the first session', () => {
    // Act
    const result = validate(appointmentSchema, { ...ONE, repeat: { frequency: 'weekly', until: '2027-12-16' } })

    // Assert
    expect(result.success).toBe(true)
  })
})

describe('seriesDates', () => {
  it('AC-2 · a weekly series of 10 sessions goes from 16/12/2026 to 17/02/2027', () => {
    // Act
    const dates = seriesDates('2026-12-16', { frequency: 'weekly', count: 10 })

    // Assert
    expect(dates).toHaveLength(10)
    expect([dates[0], dates[9]]).toEqual(['2026-12-16', '2027-02-17'])
  })

  it('AC-4 · a monthly series falls on the last day of a shorter month', () => {
    // Act
    const dates = seriesDates('2027-01-31', { frequency: 'monthly', count: 4 })

    // Assert
    expect(dates).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
  })

  it('AC-5 · a series every two weeks includes its end date', () => {
    // Act
    const dates = seriesDates('2026-12-16', { frequency: 'biweekly', until: '2027-01-13' })

    // Assert
    expect(dates).toEqual(['2026-12-16', '2026-12-30', '2027-01-13'])
  })

  it('AC-2 · a daily series adds one day at a time across the year', () => {
    // Act
    const dates = seriesDates('2026-12-30', { frequency: 'daily', count: 3 })

    // Assert
    expect(dates).toEqual(['2026-12-30', '2026-12-31', '2027-01-01'])
  })
})

describe('Brasília time', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('AC-1 · 14:00 on 2026-12-16 in Brasília is 17:00 UTC', () => {
    // Act
    const instant = saoPauloInstant('2026-12-16', '14:00')

    // Assert
    expect(instant.toISOString()).toBe('2026-12-16T17:00:00.000Z')
  })

  it('AC-16 · 23:30 UTC on 2026-12-16 is 20:30 of the same day in Brasília, even in a device in Lisbon', () => {
    // Arrange
    vi.stubEnv('TZ', 'Europe/Lisbon')

    // Act
    const parts = saoPauloParts('2026-12-16T23:30:00Z')

    // Assert
    expect(parts).toEqual({ date: '2026-12-16', time: '20:30' })
  })

  it('AC-16 · 02:30 UTC belongs to the day before in Brasília', () => {
    // Act
    const parts = saoPauloParts('2026-12-17T02:30:00Z')

    // Assert
    expect(parts).toEqual({ date: '2026-12-16', time: '23:30' })
  })

  it('AC-12 · the week of a date goes from Monday to Sunday', () => {
    // Act
    const days = weekDays('2026-12-16')

    // Assert
    expect([days[0], days[6]]).toEqual(['2026-12-14', '2026-12-20'])
  })

  it('AC-12 · the week of a Sunday starts on the Monday before it', () => {
    // Act
    const days = weekDays('2026-12-20')

    // Assert
    expect(days[0]).toBe('2026-12-14')
  })
})

describe('appointmentListQuerySchema', () => {
  it('AC-17 · accepts a period of 42 days and an optional patient', () => {
    // Act
    const result = validate(appointmentListQuerySchema, { from: '2026-12-01', to: '2027-01-11' })

    // Assert
    expect(result).toEqual({ success: true, data: { from: '2026-12-01', to: '2027-01-11', patientId: null } })
  })

  it.each([
    [{ from: '2026-12-01', to: '2027-01-12' }, 'to', APPOINTMENT_MESSAGES.period],
    [{ from: '2026-12-10', to: '2026-12-09' }, 'to', APPOINTMENT_MESSAGES.period],
    [{ from: '2026-13-01', to: '2026-12-09' }, 'from', APPOINTMENT_MESSAGES.date],
    [{ from: '2026-12-01' }, 'to', APPOINTMENT_MESSAGES.date],
    [{ from: '2026-12-01', to: '2026-12-02', patientId: ['a', 'b'] }, 'patientId', APPOINTMENT_MESSAGES.patient],
  ])('AC-17 · refuses %o', (query, field, message) => {
    // Act
    const result = validate(appointmentListQuerySchema, query)

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })
})

describe('SPEC-006 · changes', () => {
  const CHANGE = { date: '2026-12-16', time: '14:00', durationMinutes: 50, type: 'session', notes: null, scope: 'this', revision: 1 }

  it('AC-2 · moves a session by the same difference of date and time as another', () => {
    // Act
    const moved = shiftLike('2027-01-13T17:00:00Z', '2027-01-06T17:00:00Z', '2027-01-07T18:00:00Z')

    // Assert
    expect(moved.toISOString()).toBe('2027-01-14T18:00:00.000Z')
  })

  it('AC-2 · keeps the time in Brasília across a change of its clock', () => {
    // Act: in 2018 the daylight saving time began on 4 November
    const moved = shiftLike('2018-11-07T16:00:00Z', '2018-10-31T17:00:00Z', '2018-10-31T18:00:00Z')

    // Assert
    expect(saoPauloParts(moved)).toEqual({ date: '2018-11-07', time: '15:00' })
  })

  it.each([
    ['durationMinutes', APPOINTMENT_MESSAGES.duration],
    ['type', APPOINTMENT_MESSAGES.type],
    ['notes', APPOINTMENT_MESSAGES.notes],
    ['scope', APPOINTMENT_MESSAGES.scope],
    ['revision', APPOINTMENT_MESSAGES.revision],
  ])('AC-10 · refuses a change without %s instead of filling it in', (field, message) => {
    // Arrange
    const change = { ...CHANGE, [field]: undefined }

    // Act
    const result = validate(appointmentChangeSchema, change)

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })

  it.each([['0202-12-16'], ['1899-12-31'], ['2101-01-01']])('AC-10 · refuses the date %s, out of the years of a schedule', (date) => {
    // Act
    const result = validate(appointmentChangeSchema, { ...CHANGE, date })

    // Assert
    expect(result).toEqual({ success: false, fields: { date: APPOINTMENT_MESSAGES.date } })
  })

  it('AC-12 · drops an account, a series, a patient and a status sent in a change', () => {
    // Act
    const result = validate(appointmentChangeSchema, { ...CHANGE, accountId: 'x', seriesId: 'x', patientId: 'x', status: 'cancelled' })

    // Assert
    expect(result).toEqual({ success: true, data: { ...CHANGE, allowOverlap: false } })
  })
})
