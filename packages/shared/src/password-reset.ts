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

export const newPassword = z
  .string({ error: SIGN_UP_MESSAGES.password })
  .refine(isStrongPassword, { error: SIGN_UP_MESSAGES.password })

/** For the rules between the fields: they only matter once the new password itself is valid, and also run without a body. */
export const whenPasswordValid = (payload: { value: unknown }) =>
  newPassword.safeParse((payload.value as { password?: unknown } | undefined)?.password).success

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1).max(512),
    password: newPassword,
    confirmation: z.string({ error: PASSWORD_RESET_MESSAGES.mismatch }),
  })
  .refine((input) => input.password === input.confirmation, {
    error: PASSWORD_RESET_MESSAGES.mismatch,
    path: ['confirmation'],
    when: whenPasswordValid,
  })

export type ResetPasswordInput = z.input<typeof resetPasswordSchema>

/** Why a reset link is refused: 410 for `expired`, 400 for `invalid`. */
export type ResetLinkRefusal = 'expired' | 'invalid'
