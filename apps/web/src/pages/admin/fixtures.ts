import type { AccountList, AccountSummary, PlatformTicket, PlatformTicketList, PlatformTicketSummary, PlatformUsage } from '@favo/shared'
import { ANSWER, QUESTION, summary } from '@/pages/support/fixtures'

/** Created at 22:30 of 16/12/2026 in Brasília, already the 17th in UTC; last used at 23:30 of 31/12/2026, already 2027 in UTC. */
export function account(id: string, overrides: Partial<AccountSummary> = {}): AccountSummary {
  return {
    id,
    name: 'Ana Souza',
    email: 'ana.souza@exemplo.com',
    createdAt: '2026-12-17T01:30:00.000Z',
    active: true,
    patients: 12,
    lastAccessAt: '2027-01-01T02:30:00.000Z',
    appointmentsThisMonth: 30,
    ...overrides,
  }
}

export function accountList(accounts: AccountSummary[] = [], overrides: Partial<AccountList> = {}): AccountList {
  return { accounts, total: accounts.length, page: 1, size: 10, ...overrides }
}

export function adminTicket(id: string, overrides: Partial<PlatformTicketSummary> = {}): PlatformTicketSummary {
  return { ...summary(id), openedBy: { name: 'Ana Souza', email: 'ana.souza@exemplo.com' }, ...overrides }
}

export function adminTicketList(tickets: PlatformTicketSummary[] = [], overrides: Partial<PlatformTicketList> = {}): PlatformTicketList {
  return { tickets, total: tickets.length, page: 1, size: 10, ...overrides }
}

export const OPEN_TICKET: PlatformTicket = { ...adminTicket('t1'), messages: [QUESTION] }
export const ANSWERED_TICKET: PlatformTicket = { ...OPEN_TICKET, status: 'answered', lastMessageAt: ANSWER.sentAt, messages: [QUESTION, ANSWER] }
export const CLOSED_TICKET: PlatformTicket = { ...ANSWERED_TICKET, status: 'closed' }

/** December of 2026 back to January, with a month without appointments. */
export const USAGE: PlatformUsage = {
  accounts: 12,
  activeAccounts: 9,
  appointments: Array.from({ length: 12 }, (_, back) => ({ month: `2026-${String(12 - back).padStart(2, '0')}`, count: back === 3 ? 0 : 1200 + back })),
}
