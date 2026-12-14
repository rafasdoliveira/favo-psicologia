import { z } from 'zod'
import { isStrongPassword, SIGN_UP_MESSAGES } from './auth.js'

/** Texts of SPEC-003 (reset a forgotten password), as the screens show them. */
export const PASSWORD_RESET_MESSAGES = {
  sent: (email: string) => `Se houver uma conta com ${email}, enviamos um link para criar uma nova senha.`,
  passwordChanged: 'Senha alterada. Entre com a nova senha.',
  linkExpired: 'Este link expirou. Peça um novo link para criar sua senha.',
  linkInvalid: 'Este link não é válido. Peça um novo link para criar sua senha.',
  mismatch: 'As senhas não são iguais.',
} as const

const newPassword = z
  .string({ error: SIGN_UP_MESSAGES.password })
  .refine(isStrongPassword, { error: SIGN_UP_MESSAGES.password })

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1).max(512),
    password: newPassword,
    confirmation: z.string({ error: PASSWORD_RESET_MESSAGES.mismatch }),
  })
  .refine((input) => input.password === input.confirmation, {
    error: PASSWORD_RESET_MESSAGES.mismatch,
    path: ['confirmation'],
    // The mismatch only matters once the password itself is valid
    when: (payload) => newPassword.safeParse((payload.value as { password?: unknown }).password).success,
  })

export type ResetPasswordInput = z.input<typeof resetPasswordSchema>

/** Why a reset link is refused: 410 for `expired`, 400 for `invalid`. */
export type ResetLinkRefusal = 'expired' | 'invalid'
