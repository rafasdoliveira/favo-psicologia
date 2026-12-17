import { describe, expect, it } from 'vitest'
import { validate } from './auth.js'
import { MAX_SUBJECT_LENGTH, MAX_TICKET_MESSAGE_LENGTH, SUPPORT_MESSAGES, supportReplySchema, supportTicketSchema } from './support.js'

const TICKET = { id: '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d', subject: 'Agenda', message: 'Não abre.\n\nDesde ontem.' }

// SPEC-013 · Open and follow support tickets
describe('supportTicketSchema', () => {
  it('AC-1 · keeps the line breaks of the message and takes them out of the subject', () => {
    // Act
    const result = validate(supportTicketSchema, { ...TICKET, subject: '  Agenda\n não abre ' })

    // Assert
    expect(result).toEqual({ success: true, data: { ...TICKET, subject: 'Agenda não abre' } })
  })

  it('AC-3 · accepts the longest subject and message', () => {
    // Act
    const result = validate(supportTicketSchema, {
      ...TICKET,
      subject: 'a'.repeat(MAX_SUBJECT_LENGTH),
      message: 'a'.repeat(MAX_TICKET_MESSAGE_LENGTH),
    })

    // Assert
    expect(result.success).toBe(true)
  })

  it.each([
    ['no subject', { subject: undefined }, { subject: SUPPORT_MESSAGES.subject }],
    ['a blank subject', { subject: ' \n ' }, { subject: SUPPORT_MESSAGES.subject }],
    ['a subject too long', { subject: 'a'.repeat(121) }, { subject: SUPPORT_MESSAGES.subjectLimit }],
    ['no message', { message: undefined }, { message: SUPPORT_MESSAGES.message }],
    ['a blank message', { message: ' \n ' }, { message: SUPPORT_MESSAGES.message }],
    ['a message too long', { message: 'a'.repeat(5001) }, { message: SUPPORT_MESSAGES.messageLimit }],
    ['an id that is not one', { id: 'x' }, { id: SUPPORT_MESSAGES.id }],
  ])('AC-3 · refuses %s', (_, changes, fields) => {
    // Act
    const result = validate(supportTicketSchema, { ...TICKET, ...changes })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })
})

describe('supportReplySchema', () => {
  it.each([
    ['blank', ' ', SUPPORT_MESSAGES.message],
    ['too long', 'a'.repeat(5001), SUPPORT_MESSAGES.messageLimit],
  ])('AC-3 · refuses a reply that is %s', (_, text, expected) => {
    // Act
    const result = validate(supportReplySchema, { message: text })

    // Assert
    expect(result).toEqual({ success: false, fields: { message: expected } })
  })
})
