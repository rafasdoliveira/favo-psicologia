import type { SupportMessage, SupportTicket, SupportTicketList, SupportTicketSummary } from '@favo/shared'

/** Opened at 09:05 of 16/12/2026 in Brasília. */
export function summary(id: string, overrides: Partial<SupportTicketSummary> = {}): SupportTicketSummary {
  return { id, subject: 'Agenda não abre', status: 'open', openedAt: '2026-12-16T12:05:00.000Z', lastMessageAt: '2026-12-16T12:05:00.000Z', ...overrides }
}

export function ticketList(tickets: SupportTicketSummary[] = [], overrides: Partial<SupportTicketList> = {}): SupportTicketList {
  return { tickets, total: tickets.length, page: 1, size: 20, ...overrides }
}

export const QUESTION: SupportMessage = { id: 'm1', author: 'user', text: 'Não abre.\n\nDesde ontem.', sentAt: '2026-12-16T12:05:00.000Z' }
/** 22:30 of 16/12 in Brasília. */
export const ANSWER: SupportMessage = { id: 'm2', author: 'platform', text: 'Já corrigimos.', sentAt: '2026-12-17T01:30:00.000Z' }

export const OPEN: SupportTicket = { ...summary('t1'), messages: [QUESTION] }
export const ANSWERED: SupportTicket = { ...OPEN, status: 'answered', lastMessageAt: ANSWER.sentAt, messages: [QUESTION, ANSWER] }
export const CLOSED: SupportTicket = { ...ANSWERED, status: 'closed' }
