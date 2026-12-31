import { describe, expect, it } from 'vitest'
import { validate } from './auth.js'
import {
  MAX_SUBJECT_LENGTH,
  MAX_TICKET_MESSAGE_LENGTH,
  SUPPORT_MESSAGES,
  supportReplySchema,
  supportTicketListQuerySchema,
  supportTicketSchema,
  ticketAnswerSchema,
  ticketCloseSchema,
  ticketNumberOf,
} from './support.js'

const TICKET = { id: '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d', subject: 'Agenda', message: 'Não abre.\n\nDesde ontem.' }

// SPEC-013 · Open and follow support tickets
describe('supportTicketSchema', () => {
  it('AC-1 · keeps the line breaks of the message and takes them out of the subject', () => {
    // Act
    const result = validate(supportTicketSchema, { ...TICKET, subject: '  Agenda\n não abre ' })

    // Assert
    expect(result).toEqual({ success: true, data: { ...TICKET, subject: 'Agenda não abre', linkedCode: null } })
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
    const result = validate(supportReplySchema, { id: TICKET.id, message: text })

    // Assert
    expect(result).toEqual({ success: false, fields: { message: expected } })
  })
})

// SPEC-024 · Follow support tickets as a history
describe('the code of a ticket', () => {
  it.each([
    ['CH-1038', 1038],
    [' ch-1038 ', 1038],
    ['1038', 1038],
    ['CH 1038', null],
    ['CH-', null],
    ['1234567890', null],
    ['', null],
  ])('AC-18 · reads %j as %s', (text, number) => {
    // Act
    const read = ticketNumberOf(text)

    // Assert
    expect(read).toBe(number)
  })

  it.each([
    ['1038', 'CH-1038'],
    [' ', null],
    [null, null],
  ])('AC-18 · a ticket sent with the code %j is linked to %s', (linkedCode, expected) => {
    // Act
    const result = validate(supportTicketSchema, { ...TICKET, linkedCode })

    // Assert
    expect(result).toMatchObject({ success: true, data: { linkedCode: expected } })
  })

  it('AC-19 · refuses a text that is not a code', () => {
    // Act
    const result = validate(supportTicketSchema, { ...TICKET, linkedCode: 'o de ontem' })

    // Assert
    expect(result).toEqual({ success: false, fields: { linkedCode: SUPPORT_MESSAGES.linkedCode } })
  })
})

describe('what is sent without knowing the last message', () => {
  it.each([
    ['a reply without an id', supportReplySchema, { message: 'Oi' }, 'id'],
    ['an answer', ticketAnswerSchema, { message: 'Oi' }, 'lastMessageId'],
    ['a closing', ticketCloseSchema, { lastMessageId: 'm1' }, 'lastMessageId'],
  ])('AC-29 · refuses %s', (_, schema, input, field) => {
    // Act
    const result = validate(schema, input)

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: 'Recarregue a página e tente de novo.' } })
  })
})

describe('supportTicketListQuerySchema', () => {
  it('AC-2, AC-3 · a blank search and status are the same as none', () => {
    // Act
    const result = validate(supportTicketListQuerySchema, { search: '  ', status: '' })

    // Assert
    expect(result).toMatchObject({ success: true, data: { search: '', status: undefined } })
  })

  it('AC-2 · a search drops what the database does not store', () => {
    // Act
    const result = validate(supportTicketListQuerySchema, { search: '\0agenda' })

    // Assert
    expect(result).toMatchObject({ success: true, data: { search: 'agenda' } })
  })

  it.each([
    ['a search over 200 characters', { search: 'a'.repeat(201) }, { search: 'Informe uma busca de até 200 caracteres.' }],
    ['an unknown status', { status: 'pending' }, { status: 'Escolha entre abertos, respondidos e fechados.' }],
  ])('AC-29 · refuses %s', (_, query, fields) => {
    // Act
    const result = validate(supportTicketListQuerySchema, query)

    // Assert
    expect(result).toEqual({ success: false, fields })
  })
})
