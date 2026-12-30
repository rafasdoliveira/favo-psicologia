import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { monthsOfCare, PROGRESS_NOTE_MESSAGES, progressNoteCorrectionSchema, progressNoteSchema, sessionDayBr } from './progress-notes.js'
import { validate } from './auth.js'

const NOTE = {
  id: '7d3f0c62-2a4b-4c1e-9a55-1f2d3c4b5a69',
  date: '2026-12-16',
  time: '14:00',
  text: 'Brincou com os bonecos.\n\nFalou da escola.',
  appointmentId: '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d',
}

// SPEC-011 · Write and read progress notes
describe('progressNoteSchema', () => {
  beforeEach(() => {
    // 14:30 in Brasília
    vi.useFakeTimers({ now: new Date('2026-12-16T17:30:00Z') })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('AC-1 · accepts a note as it was typed', () => {
    // Act
    const result = validate(progressNoteSchema, NOTE)

    // Assert
    expect(result).toEqual({ success: true, data: NOTE })
  })

  it.each([
    ['left out', undefined],
    ['null', null],
    ['empty', ''],
  ])('AC-2 · the appointment may be %s', (_, appointmentId) => {
    // Act
    const result = validate(progressNoteSchema, { ...NOTE, appointmentId })

    // Assert
    expect(result).toMatchObject({ success: true, data: { appointmentId: null } })
  })

  it.each([
    ['this very minute', { time: '14:30' }],
    ['the first day accepted', { date: '1900-01-01' }],
    ['a text at the limit', { text: 'a'.repeat(20_000) }],
  ])('AC-8 · accepts %s', (_, changes) => {
    // Act
    const result = validate(progressNoteSchema, { ...NOTE, ...changes })

    // Assert
    expect(result.success).toBe(true)
  })

  it.each([
    ['no date', { date: '' }, { date: PROGRESS_NOTE_MESSAGES.date }],
    ['a date that does not exist', { date: '2026-02-30' }, { date: PROGRESS_NOTE_MESSAGES.date }],
    ['a date before 1900', { date: '1899-12-31' }, { date: PROGRESS_NOTE_MESSAGES.date }],
    ['no time', { time: '' }, { time: PROGRESS_NOTE_MESSAGES.time }],
    ['a time that does not exist', { time: '24:00' }, { time: PROGRESS_NOTE_MESSAGES.time }],
    ['the next minute', { time: '14:31' }, { date: PROGRESS_NOTE_MESSAGES.future }],
    ['tomorrow', { date: '2026-12-17', time: '08:00' }, { date: PROGRESS_NOTE_MESSAGES.future }],
    ['no text', { text: undefined }, { text: PROGRESS_NOTE_MESSAGES.text }],
    ['a text of spaces only', { text: ' \n ' }, { text: PROGRESS_NOTE_MESSAGES.text }],
    ['a text over the limit', { text: 'a'.repeat(20_001) }, { text: PROGRESS_NOTE_MESSAGES.textLimit }],
    ['an appointment that is not an id', { appointmentId: 'a1' }, { appointmentId: PROGRESS_NOTE_MESSAGES.appointment }],
    ['an id that is not one', { id: 'n1' }, { id: PROGRESS_NOTE_MESSAGES.id }],
    ['nothing', { date: '', time: '', text: '' }, { date: PROGRESS_NOTE_MESSAGES.date, time: PROGRESS_NOTE_MESSAGES.time, text: PROGRESS_NOTE_MESSAGES.text }],
  ])('AC-8 · refuses %s', (_, changes, fields) => {
    // Act
    const result = validate(progressNoteSchema, { ...NOTE, ...changes })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it('takes out of the text what the database refuses', () => {
    // Act
    const result = validate(progressNoteSchema, { ...NOTE, text: 'Desenhou\0 um \ud83d sol 😀' })

    // Assert
    expect(result).toMatchObject({ data: { text: 'Desenhou um  sol 😀' } })
  })
})

// SPEC-012 · Correct a progress note
describe('progressNoteCorrectionSchema', () => {
  const { id: _, ...FIELDS } = NOTE

  it('AC-1 · accepts the fields over the version read', () => {
    // Act
    const result = validate(progressNoteCorrectionSchema, { ...FIELDS, version: 1 })

    // Assert
    expect(result).toEqual({ success: true, data: { ...FIELDS, version: 1 } })
  })

  it.each([
    ['no version', { version: undefined }, { version: PROGRESS_NOTE_MESSAGES.id }],
    ['a version that is not one', { version: 0 }, { version: PROGRESS_NOTE_MESSAGES.id }],
    ['a session in the future', { date: '2099-01-01' }, { date: PROGRESS_NOTE_MESSAGES.future }],
    ['no text', { text: '' }, { text: PROGRESS_NOTE_MESSAGES.text }],
  ])('AC-6 · refuses %s', (_, changes, fields) => {
    // Act
    const result = validate(progressNoteCorrectionSchema, { ...FIELDS, version: 1, ...changes })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })
})

// SPEC-022 · Follow a patient without leaving the page
describe('sessionDayBr', () => {
  it.each([
    ['2026-12-30', 'Hoje, 30 de dezembro'],
    ['2026-12-28', '28 de dezembro'],
    ['2025-12-28', '28 de dezembro de 2025'],
    ['2026-01-01', '1 de janeiro'],
  ])('AC-16 · says the day of the session of %s', (date, text) => {
    // Act
    const shown = sessionDayBr(date, '2026-12-30')

    // Assert
    expect(shown).toBe(text)
  })
})

describe('monthsOfCare', () => {
  it.each([
    ['2026-03-09', '2026-12-30', 'em 10 meses'],
    ['2026-12-01', '2026-12-30', 'em 1 mês'],
    ['2026-11-30', '2026-12-01', 'em 2 meses'],
    ['2025-12-30', '2026-01-02', 'em 2 meses'],
  ])('AC-23 · counts the months of the calendar from %s to %s, both included', (first, last, text) => {
    // Act
    const shown = monthsOfCare(first, last)

    // Assert
    expect(shown).toBe(text)
  })
})
