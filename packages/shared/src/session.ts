import { z } from 'zod'
import type { AccountFeatures } from './account-features.js'
import { normalizeEmail } from './auth.js'

/** Texts of SPEC-002 (sign in and out), as the screens show them. */
export const SESSION_MESSAGES = {
  missingCredentials: 'Informe seu e-mail e sua senha.',
  wrongCredentials: 'E-mail ou senha incorretos.',
  tooManySignIns: 'Muitas tentativas. Tente novamente em 15 minutos.',
  emailNotConfirmed: 'Confirme seu e-mail para entrar.',
  accountDeactivated: 'Sua conta está desativada. Para saber mais, fale com o suporte do Favo.',
  sessionExpired: 'Sua sessão expirou. Entre novamente.',
  signedOut: 'Você saiu da sua conta.',
  signInRequired: 'Entre para continuar.',
  noAccess: 'Você não tem acesso a esta área.',
} as const

export const signInSchema = z.object({
  email: z
    .string({ error: SESSION_MESSAGES.missingCredentials })
    .transform(normalizeEmail)
    .pipe(z.string().min(1, { error: SESSION_MESSAGES.missingCredentials }).max(254)),
  // The upper bound keeps a huge body from costing a slow hash
  password: z
    .string({ error: SESSION_MESSAGES.missingCredentials })
    .min(1, { error: SESSION_MESSAGES.missingCredentials })
    .max(1024),
})

export type SignInInput = z.input<typeof signInSchema>

/** Why a correct sign-in is refused (403). */
export type SignInRefusal = 'email-not-confirmed' | 'account-deactivated'

/** Why a refresh is refused (401): never signed in on this browser, or a session that ended. */
export type RefreshRefusal = 'no-session' | 'session-expired'

export interface SessionUser {
  id: string
  name: string
  email: string
  platformAdmin: boolean
  /** Null for a platform admin, who has none (SPEC-014). */
  account: { id: string; name: string; features: AccountFeatures } | null
}

/** Answer of the sign-in and of the refresh; the refresh token goes only in the HttpOnly cookie. */
export interface SessionResponse {
  accessToken: string
  /** Seconds until the access token expires. */
  expiresIn: number
  user: SessionUser
}
