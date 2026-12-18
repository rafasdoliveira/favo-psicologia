import { z } from 'zod'
import { isRealDate, scheduleDate } from './appointments.js'
import { pageFields } from './patients.js'
import { SUPPORT_MESSAGES } from './support.js'
import type { SupportMessage, SupportTicketSummary, TicketStatus } from './support.js'

/** Texts of SPEC-014 (sign in as the platform admin and manage the accounts), as the admin reads them. */
export const PLATFORM_ADMIN_MESSAGES = {
  noAccounts: 'Nenhuma conta ainda.',
  confirmDeactivate: (name: string) => `Desativar a conta de ${name}?`,
  deactivateEffect: 'Quem usa esta conta não conseguirá mais entrar. Nada do que foi registrado é apagado.',
  deactivated: 'Conta desativada.',
  reactivated: 'Conta reativada.',
  accountNotFound: 'Conta não encontrada.',
  active: 'Informe se a conta fica ativa.',
  // SPEC-017
  noMatch: 'Nenhuma conta encontrada com esses filtros.',
  search: 'Informe uma busca de até 200 caracteres.',
  status: 'Escolha uma situação válida.',
  date: 'Informe uma data válida.',
  period: 'A data inicial deve ser antes da final.',
} as const

export const ACCOUNT_STATUSES = ['active', 'deactivated'] as const
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number]

/** A blank date in the address leaves that side of the period open (SPEC-017, AC-7). */
const periodSide = z.preprocess((value) => (value === '' ? undefined : value), scheduleDate(PLATFORM_ADMIN_MESSAGES.date).optional())

export const accountListQuerySchema = z
  .object({
    search: z
      .string({ error: PLATFORM_ADMIN_MESSAGES.search })
      .optional()
      .transform((value) => value?.trim() ?? '')
      .refine((value) => value.length <= 200, { error: PLATFORM_ADMIN_MESSAGES.search }),
    status: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.enum(ACCOUNT_STATUSES, { error: PLATFORM_ADMIN_MESSAGES.status }).optional(),
    ),
    from: periodSide,
    to: periodSide,
    ...pageFields,
  })
  // Without two real dates the order is not checked: their own messages already answer
  .refine(({ from, to }) => !isRealDate(from) || !isRealDate(to) || from <= to, { path: ['to'], error: PLATFORM_ADMIN_MESSAGES.period })
export const accountActiveSchema = z.object({ active: z.boolean({ error: PLATFORM_ADMIN_MESSAGES.active }) })

export type AccountListQuery = z.output<typeof accountListQuerySchema>
export type AccountListFilters = Omit<AccountListQuery, 'page' | 'size'>
export type AccountActiveInput = z.output<typeof accountActiveSchema>

/** All the platform admin sees of an account: of its patients and appointments, only how many (ADR-023, ADR-027). */
export interface AccountSummary {
  id: string
  name: string
  /** Of its owner. */
  email: string | null
  createdAt: string
  active: boolean
  /** Active or not. */
  patients: number
  /** The last use of a session of the account; `null` when none was ever used. */
  lastAccessAt: string | null
  /** In the current month in Brasília: the ones that already started and are not cancelled (SPEC-016, AC-3). */
  appointmentsThisMonth: number
}

/** The newest first. */
export interface AccountList {
  accounts: AccountSummary[]
  total: number
  page: number
  size: number
}

// ── Support tickets, as the platform admin answers them (SPEC-015) ─────────

export const PLATFORM_TICKET_MESSAGES = {
  none: { open: 'Nenhum chamado aberto.', answered: 'Nenhum chamado respondido.', closed: 'Nenhum chamado fechado.' },
  status: 'Escolha entre abertos, respondidos e fechados.',
  team: 'Equipe da plataforma',
  confirmClose: 'Fechar este chamado?',
  closeEffect: 'Quem abriu não poderá mais responder nele.',
  closed: 'Chamado fechado.',
  newMessage: 'Chegou uma mensagem nova neste chamado. Recarregue a página antes de fechar.',
} as const

export const TICKET_STATUSES = ['open', 'answered', 'closed'] as const satisfies readonly TicketStatus[]

export const platformTicketListQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES, { error: PLATFORM_TICKET_MESSAGES.status }).default('open'),
  ...pageFields,
})

export const ticketCloseSchema = z.object({
  /** The last message the admin saw: one that arrived after it keeps the ticket open (AC-10). */
  lastMessageId: z.guid({ error: SUPPORT_MESSAGES.id }).toLowerCase(),
})

export type PlatformTicketListQuery = z.output<typeof platformTicketListQuerySchema>
export type TicketCloseInput = z.output<typeof ticketCloseSchema>

/** Of who opened the ticket, only this (AC-15). */
export interface TicketOpener {
  name: string
  email: string
}

export interface PlatformTicketSummary extends SupportTicketSummary {
  openedBy: TicketOpener
}

/** Open ones: who has waited longest first; the others: the most recent last message first. */
export interface PlatformTicketList {
  tickets: PlatformTicketSummary[]
  total: number
  page: number
  size: number
}

/** With every message, the oldest first. */
export interface PlatformTicket extends PlatformTicketSummary {
  messages: SupportMessage[]
}

// ── Usage numbers of the platform (SPEC-016) ───────────────────────────────

export const USAGE_MONTHS = 12

/** Totals of the whole platform, never by account, psychologist or patient (AC-6, ADR-023). */
export interface PlatformUsage {
  accounts: number
  activeAccounts: number
  /** The last 12 months in Brasília, the current one first; `month` is `YYYY-MM`. */
  appointments: { month: string; count: number }[]
}
