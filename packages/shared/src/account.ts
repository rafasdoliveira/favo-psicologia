import { z } from 'zod'
import type { AccountFeatures } from './account-features.js'
import { personName } from './auth.js'
import { newPassword, PASSWORD_RESET_MESSAGES, whenPasswordValid } from './password-reset.js'

/** Texts of SPEC-018 (see and update my account), as the screen shows them. */
export const ACCOUNT_MESSAGES = {
  accountName: 'Informe o nome da conta, com 3 a 200 caracteres.',
  updated: 'Dados atualizados.',
  passwordChanged: 'Senha alterada.',
  wrongPassword: 'A senha atual está incorreta.',
  samePassword: 'A nova senha deve ser diferente da atual.',
  leave: 'O que você alterou nos seus dados ainda não foi salvo.',
  leaveFeatures: 'O que você mudou em Como você usa o Favo ainda não foi salvo.',
} as const

const accountName = z
  .string({ error: ACCOUNT_MESSAGES.accountName })
  .trim()
  .min(3, { error: ACCOUNT_MESSAGES.accountName })
  .max(200, { error: ACCOUNT_MESSAGES.accountName })

export const accountUpdateSchema = z.object({ name: personName, accountName })

export const passwordChangeSchema = z
  .object({
    // The upper bound keeps a huge body from costing a slow hash
    currentPassword: z
      .string({ error: ACCOUNT_MESSAGES.wrongPassword })
      .min(1, { error: ACCOUNT_MESSAGES.wrongPassword })
      .max(1024, { error: ACCOUNT_MESSAGES.wrongPassword }),
    password: newPassword,
    confirmation: z.string({ error: PASSWORD_RESET_MESSAGES.mismatch }),
  })
  .refine((input) => input.password === input.confirmation, {
    error: PASSWORD_RESET_MESSAGES.mismatch,
    path: ['confirmation'],
    when: whenPasswordValid,
  })
  .refine((input) => input.password !== input.currentPassword, {
    error: ACCOUNT_MESSAGES.samePassword,
    path: ['password'],
    when: whenPasswordValid,
  })

export type AccountUpdate = z.output<typeof accountUpdateSchema>
export type PasswordChange = z.output<typeof passwordChangeSchema>

/** What the psychologist sees of herself and of the account she is signed in to. */
export interface MyAccount {
  name: string
  email: string
  /** As typed; null for who only sublets rooms and never gave one. */
  crp: string | null
  /** The CPF or CNPJ without symbols, only of an account created without a CRP. */
  document: string | null
  features: AccountFeatures
  accountName: string
  /** Only the owner renames the account. */
  role: 'owner' | 'member'
  /** When the account was created. */
  createdAt: string
  termsAcceptedAt: string
  /** The date of the version, YYYY-MM-DD. */
  termsVersion: string
}
