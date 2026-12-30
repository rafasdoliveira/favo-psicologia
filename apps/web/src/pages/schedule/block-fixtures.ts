import type { ScheduleBlock, ScheduleSettings } from '@favo/shared'

export const VACATION: ScheduleBlock = { id: 'b1', reason: 'vacation', from: '2026-12-31', to: '2027-01-08', startTime: null, endTime: null, weekly: false }

export const LUNCH: ScheduleBlock = { id: 'b2', reason: 'personal', from: '2026-12-29', to: '2026-12-29', startTime: '12:00', endTime: '13:00', weekly: true }

/** Monday and Thursday, the last one only in the morning. */
export const SETTINGS: ScheduleSettings = {
  workingHours: [
    { weekday: 1, start: '08:00', end: '18:00' },
    { weekday: 4, start: '08:00', end: '12:00' },
  ],
  reminders: { enabled: false, daysBefore: 1, asksAnswer: true },
  professionalName: 'Helena Prado',
  remindersAvailable: true,
}

export const NO_SETTINGS: ScheduleSettings = { ...SETTINGS, workingHours: [] }
