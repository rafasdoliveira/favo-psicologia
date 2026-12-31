import { describe, expect, it } from 'vitest'
import { validate } from './auth.js'
import { PATIENT_MESSAGES, patientSchema } from './patients.js'
import { REMINDER_MESSAGES, reminderAnswerSchema } from './reminders.js'

const ADULT = { name: 'Beatriz Sampaio', birthDate: '1992-03-10', phone: '11912345678' }
const GUARDIAN = { name: 'Regina Albuquerque', relationship: 'Mãe', phone: '11912345678' }

// SPEC-031 · Remind the patients by e-mail
describe('reminders', () => {
  it.each([
    ['an adult without an e-mail', ADULT],
    ['an adult whose guardian has one', { ...ADULT, guardians: [{ ...GUARDIAN, email: 'regina@exemplo.com' }] }],
    ['a minor whose guardians have none', { ...ADULT, birthDate: '2020-03-10', email: 'theo@exemplo.com', guardians: [GUARDIAN] }],
  ])('AC-3 · refuses the reminders of %s', (_who, patient) => {
    // Act
    const result = validate(patientSchema, { ...patient, acceptsReminders: true })

    // Assert
    expect(result).toEqual({ success: false, fields: { acceptsReminders: PATIENT_MESSAGES.remindersEmail } })
  })

  it.each([
    ['an adult with an e-mail', { ...ADULT, email: 'bia@exemplo.com' }],
    ['a minor with the e-mail of one guardian', { ...ADULT, birthDate: '2020-03-10', guardians: [GUARDIAN, { ...GUARDIAN, email: 'regina@exemplo.com' }] }],
  ])('AC-2 · accepts the reminders of %s', (_who, patient) => {
    // Act
    const result = validate(patientSchema, { ...patient, acceptsReminders: true })

    // Assert
    expect(result).toMatchObject({ success: true, data: { acceptsReminders: true } })
  })

  it('AC-4 · without the choice, it stays out of the data', () => {
    // Act
    const result = validate(patientSchema, ADULT)

    // Assert
    expect(result.success && result.data.acceptsReminders).toBeUndefined()
  })

  it.each([
    [false, 'Beatriz Sampaio avisou que não vai em 31/12.'],
    [true, 'O responsável avisou que Beatriz Sampaio não vai em 31/12.'],
  ])('AC-17 · tells who is not coming, by the guardian: %s', (byGuardian, text) => {
    // Act
    const message = REMINDER_MESSAGES.declined({ patientName: 'Beatriz Sampaio', byGuardian, day: '31/12' })

    // Assert
    expect(message).toBe(text)
  })

  it('AC-14 · refuses an answer that does not exist', () => {
    // Act
    const result = validate(reminderAnswerSchema, { token: 'abc', answer: 'maybe' })

    // Assert
    expect(result).toEqual({ success: false, fields: { answer: REMINDER_MESSAGES.answer } })
  })
})
