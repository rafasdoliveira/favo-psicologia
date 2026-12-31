import { describe, expect, it } from 'vitest'
import { APPOINTMENT_MESSAGES } from './appointments.js'
import { validate } from './auth.js'
import { isOutsideWorkingHours, reminderSentence, SCHEDULE_SETTINGS_MESSAGES, scheduleSettingsSchema, weekdayOf } from './schedule-settings.js'

const THURSDAY = [{ weekday: 4, start: '08:00', end: '12:00' }]
const REMINDERS = { enabled: false, daysBefore: 1, asksAnswer: true }

// SPEC-030 · Set the working hours and block the schedule
describe('schedule settings', () => {
  it.each([
    ['2026-12-31', '08:00', 50, false],
    ['2026-12-31', '11:10', 50, false],
    ['2026-12-31', '11:30', 50, true],
    ['2026-12-31', '07:50', 50, true],
    ['2027-01-01', '09:00', 50, true],
    ['2026-12-31', '23:30', 50, true],
  ])('AC-3 · with Thursday from 08:00 to 12:00, %s at %s for %d minutes is outside: %s', (date, time, minutes, outside) => {
    // Act
    const result = isOutsideWorkingHours(THURSDAY, date, time, minutes)

    // Assert
    expect(result).toBe(outside)
  })

  it('AC-5 · without any day set, nothing is outside', () => {
    // Act
    const outside = isOutsideWorkingHours([], '2027-01-03', '03:00', 50)

    // Assert
    expect(outside).toBe(false)
  })

  it.each([
    ['2026-12-28', 1],
    ['2027-01-03', 7],
  ])('AC-1 · %s is the day %d of the week', (date, weekday) => {
    // Act
    const result = weekdayOf(date)

    // Assert
    expect(result).toBe(weekday)
  })

  it.each([
    [{ weekday: 1, start: '18:00', end: '08:00' }, { 'workingHours.0.end': SCHEDULE_SETTINGS_MESSAGES.end }],
    [{ weekday: 1, start: '08:00', end: '08:00' }, { 'workingHours.0.end': SCHEDULE_SETTINGS_MESSAGES.end }],
    [{ weekday: 1, start: '08:00', end: '25:00' }, { 'workingHours.0.end': APPOINTMENT_MESSAGES.time }],
    [{ weekday: 8, start: '08:00', end: '12:00' }, { 'workingHours.0.weekday': SCHEDULE_SETTINGS_MESSAGES.weekday }],
  ])('AC-2 · refuses the day %o', (day, fields) => {
    // Act
    const result = validate(scheduleSettingsSchema, { workingHours: [day], reminders: REMINDERS })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it('AC-2 · refuses the same day twice', () => {
    // Act
    const result = validate(scheduleSettingsSchema, { workingHours: [...THURSDAY, ...THURSDAY], reminders: REMINDERS })

    // Assert
    expect(result).toEqual({ success: false, fields: { workingHours: SCHEDULE_SETTINGS_MESSAGES.weekday } })
  })

  it.each([0, 3, '1'])('SPEC-031 AC-1 · refuses to send %o days before', (daysBefore) => {
    // Act
    const result = validate(scheduleSettingsSchema, { workingHours: [], reminders: { ...REMINDERS, daysBefore } })

    // Assert
    expect(result).toEqual({ success: false, fields: { 'reminders.daysBefore': SCHEDULE_SETTINGS_MESSAGES.daysBefore } })
  })

  it('SPEC-031 AC-1 · writes what the patient reads', () => {
    // Act
    const sentence = reminderSentence('Helena Prado', '2026-12-31', '09:00')

    // Assert
    expect(sentence).toBe('Você tem um horário com Helena Prado em 31/12, às 09:00.')
  })
})
