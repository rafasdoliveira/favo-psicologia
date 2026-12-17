import { z } from 'zod'
import { pageFields } from './patients.js'

/** Texts of SPEC-014 (sign in as the platform admin and manage the accounts), as the admin reads them. */
export const PLATFORM_ADMIN_MESSAGES = {
  noAccounts: 'Nenhuma conta ainda.',
  confirmDeactivate: (name: string) => `Desativar a conta de ${name}?`,
  deactivateEffect: 'Quem usa esta conta não conseguirá mais entrar. Nada do que foi registrado é apagado.',
  deactivated: 'Conta desativada.',
  reactivated: 'Conta reativada.',
  accountNotFound: 'Conta não encontrada.',
  active: 'Informe se a conta fica ativa.',
} as const

export const accountListQuerySchema = z.object(pageFields)
export const accountActiveSchema = z.object({ active: z.boolean({ error: PLATFORM_ADMIN_MESSAGES.active }) })

export type AccountListQuery = z.output<typeof accountListQuerySchema>
export type AccountActiveInput = z.output<typeof accountActiveSchema>

/** All the platform admin sees of an account: nothing of its patients, not even a number (ADR-023). */
export interface AccountSummary {
  id: string
  name: string
  /** Of its owner. */
  email: string | null
  createdAt: string
  active: boolean
}

/** The newest first. */
export interface AccountList {
  accounts: AccountSummary[]
  total: number
  page: number
  size: number
}
