import type { AccountList, AccountSummary, PlatformTicket, PlatformTicketList, PlatformTicketSummary } from '@favo/shared'
import { ANSWER, QUESTION, summary } from '@/pages/support/fixtures'

/** Created at 22:30 of 16/12/2026 in Brasília, already the 17th in UTC. */
export function account(id: string, overrides: Partial<AccountSummary> = {}): AccountSummary {
  return { id, name: 'Ana Souza', email: 'ana.souza@exemplo.com', createdAt: '2026-12-17T01:30:00.000Z', active: true, ...overrides }
}

export function accountList(accounts: AccountSummary[] = [], overrides: Partial<AccountList> = {}): AccountList {
  return { accounts, total: accounts.length, page: 1, size: 20, ...overrides }
}

export function adminTicket(id: string, overrides: Partial<PlatformTicketSummary> = {}): PlatformTicketSummary {
  return { ...summary(id), openedBy: { name: 'Ana Souza', email: 'ana.souza@exemplo.com' }, ...overrides }
}

export function adminTicketList(tickets: PlatformTicketSummary[] = [], overrides: Partial<PlatformTicketList> = {}): PlatformTicketList {
  return { tickets, total: tickets.length, page: 1, size: 20, ...overrides }
}

export const OPEN_TICKET: PlatformTicket = { ...adminTicket('t1'), messages: [QUESTION] }
export const ANSWERED_TICKET: PlatformTicket = { ...OPEN_TICKET, status: 'answered', lastMessageAt: ANSWER.sentAt, messages: [QUESTION, ANSWER] }
export const CLOSED_TICKET: PlatformTicket = { ...ANSWERED_TICKET, status: 'closed' }
