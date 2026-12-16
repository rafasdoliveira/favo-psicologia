import { describe, expect, it } from 'vitest'
import { ANAMNESIS_MESSAGES, ANAMNESIS_QUESTIONS, anamnesisSaveSchema } from './anamnesis.js'
import { ANAMNESIS_SECTIONS } from './anamnesis-model.js'
import { addDays } from './appointments.js'
import { validate } from './auth.js'
import { todayInSaoPaulo } from './patients.js'

const save = (answers: unknown, finish = false) => validate(anamnesisSaveSchema, { revision: 0, answers, finish })

// SPEC-009 · Fill in the anamnesis of a patient
describe('anamnesis', () => {
  it('AC-1 · the model has the ten sections in order, and each question its own id', () => {
    // Act
    const titles = ANAMNESIS_SECTIONS.map((section) => section.title)

    // Assert
    expect(titles).toEqual([
      'Identificação',
      'Queixa Principal',
      'Aspectos Familiares',
      'Sono',
      'Alimentação',
      'Interações e Relações Sociais',
      'Aspectos Emocionais',
      'Rotina Familiar',
      'Escolar',
      'Antecedentes Familiares',
    ])
    expect(new Set(ANAMNESIS_QUESTIONS.map((question) => question.id)).size).toBe(62)
  })

  it('AC-5 · keeps a text as typed, line breaks included, and a phone as digits', () => {
    // Act
    const result = save({ mainComplaint: ' Medo de escuro.\n\nDesde março. ', emergencyPhone: '(11) 91234-5678' })

    // Assert
    expect(result).toMatchObject({
      success: true,
      data: { answers: { mainComplaint: ' Medo de escuro.\n\nDesde março. ', emergencyPhone: '11912345678' } },
    })
  })

  it.each([[''], ['  \n '], [null], ['\0']])('AC-6 · %j is no answer', (value) => {
    // Act
    const result = save({ sleepNotes: value, plannedChild: value })

    // Assert
    expect(result).toMatchObject({ success: true, data: { answers: {} } })
  })

  it.each([
    ['school', 'a'.repeat(200)],
    ['sleepNotes', 'a'.repeat(5000)],
    ['plannedChild', 'no'],
    ['interviewDate', todayInSaoPaulo()],
  ])('AC-13 · accepts %s at the limit of its rule', (id, value) => {
    // Act
    const result = save({ [id]: value })

    // Assert
    expect(result).toMatchObject({ success: true, data: { answers: { [id]: value } } })
  })

  it.each([
    ['school', 'a'.repeat(201), ANAMNESIS_MESSAGES.short],
    ['sleepNotes', 'a'.repeat(5001), ANAMNESIS_MESSAGES.long],
    ['plannedChild', 'talvez', ANAMNESIS_MESSAGES.yesNo],
    ['plannedChild', 'toString', ANAMNESIS_MESSAGES.yesNo],
    ['plannedChild', true, ANAMNESIS_MESSAGES.yesNo],
    ['interviewDate', '2026-02-30', ANAMNESIS_MESSAGES.date],
    ['interviewDate', addDays(todayInSaoPaulo(), 1), ANAMNESIS_MESSAGES.date],
    ['emergencyPhone', '1234', ANAMNESIS_MESSAGES.phone],
    ['nome_paciente', 'Maria', ANAMNESIS_MESSAGES.unknownQuestion],
  ])('AC-13 · refuses %s with %j', (id, value, message) => {
    // Act
    const result = save({ [id]: value })

    // Assert
    expect(result).toEqual({ success: false, fields: { [`answers.${id}`]: message } })
  })

  it('AC-9 · finishing needs the date of the interview and the main complaint', () => {
    // Act
    const result = save({ school: 'Escola Azul' }, true)

    // Assert
    expect(result).toEqual({
      success: false,
      fields: { 'answers.interviewDate': ANAMNESIS_MESSAGES.required, 'answers.mainComplaint': ANAMNESIS_MESSAGES.required },
    })
  })

  it.each([[undefined], [-1], [1.5], ['1']])('AC-14 · refuses the revision %j', (revision) => {
    // Act
    const result = validate(anamnesisSaveSchema, { revision, answers: {} })

    // Assert
    expect(result).toEqual({ success: false, fields: { revision: ANAMNESIS_MESSAGES.revision } })
  })
})
