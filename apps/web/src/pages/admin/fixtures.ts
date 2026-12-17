import type { AccountList, AccountSummary } from '@favo/shared'

/** Created at 22:30 of 16/12/2026 in Brasília, already the 17th in UTC. */
export function account(id: string, overrides: Partial<AccountSummary> = {}): AccountSummary {
  return { id, name: 'Ana Souza', email: 'ana.souza@exemplo.com', createdAt: '2026-12-17T01:30:00.000Z', active: true, ...overrides }
}

export function accountList(accounts: AccountSummary[] = [], overrides: Partial<AccountList> = {}): AccountList {
  return { accounts, total: accounts.length, page: 1, size: 20, ...overrides }
}
