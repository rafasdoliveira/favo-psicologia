import type { SupportMessage, SupportTicket, SupportTicketList, SupportTicketSummary } from '@favo/shared'

/** Opened at 09:05 of 16/12/2026 in Brasília. */
export function summary(id: string, overrides: Partial<SupportTicketSummary> = {}): SupportTicketSummary {
  return {
    id,
    code: 'CH-1038',
    subject: 'Agenda não abre',
    status: 'open',
    openedAt: '2026-12-16T12:05:00.000Z',
    lastMessageAt: '2026-12-16T12:05:00.000Z',
    lastActivityAt: '2026-12-16T12:05:00.000Z',
    closedAt: null,
    closedBy: null,
    ...overrides,
  }
}

export function ticketList(tickets: SupportTicketSummary[] = [], overrides: Partial<SupportTicketList> = {}): SupportTicketList {
  return { tickets, total: tickets.length, page: 1, size: 10, ...overrides }
}

export const QUESTION: SupportMessage = { id: 'm1', author: 'user', text: 'Não abre.\n\nDesde ontem.', sentAt: '2026-12-16T12:05:00.000Z' }
/** 22:30 of 16/12 in Brasília. */
export const ANSWER: SupportMessage = { id: 'm2', author: 'platform', text: 'Já corrigimos.', sentAt: '2026-12-17T01:30:00.000Z' }

/** 08:15 of 17/12 in Brasília. */
const CLOSED_AT = '2026-12-17T11:15:00.000Z'

export const OPEN: SupportTicket = { ...summary('t1'), messages: [QUESTION], linkedTo: null, continuedIn: [] }
export const ANSWERED: SupportTicket = { ...OPEN, status: 'answered', lastMessageAt: ANSWER.sentAt, lastActivityAt: ANSWER.sentAt, messages: [QUESTION, ANSWER] }
export const CLOSED: SupportTicket = { ...ANSWERED, status: 'closed', closedAt: CLOSED_AT, closedBy: 'user', lastActivityAt: CLOSED_AT }
