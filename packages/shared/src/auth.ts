import { z } from 'zod'
import { accountFeatures } from './account-features.js'
import { isValidTaxDocument, taxDocumentKey } from './tax-document.js'

/** Version of the terms of use and privacy policy a sign-up accepts (SPEC-001, AC-2). */
export const TERMS_VERSION = '2026-12-14'

export const SIGN_UP_MESSAGES = {
  name: 'Informe seu nome completo.',
  crp: 'Informe o CRP no formato 00/000000.',
  document: 'Informe um CPF ou CNPJ válido.',
  email: 'Informe um e-mail válido.',
  password:
    'A senha deve ter de 8 a 128 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.',
  acceptedTerms: 'Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.',
  crpTaken: 'Não foi possível concluir o cadastro com este CRP. Abra um chamado para o suporte do Favo.',
} as const

export const TOO_MANY_ATTEMPTS = 'Muitas tentativas. Tente novamente em alguns minutos.'

// Regional councils 01 to 24, a slash and 4 to 6 digits (SPEC-001, AC-11)
const CRP_PATTERN = /^(0[1-9]|1\d|2[0-4])\/\d{4,6}$/

export function isCrp(crp: string) {
  return CRP_PATTERN.test(crp)
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

/**
 * The CRP to compare: leading zeros only pad the same registration (CRP-SP writes 06/000470, CRP-RS pads to
 * five digits), so they are dropped here; the CRP is stored as typed (SPEC-001, AC-9).
 */
export function crpKey(crp: string) {
  const [region, number] = crp.trim().split('/')
  return `${region}/${number.replace(/^0+(?=\d)/, '')}`
}

/** What a password needs (SPEC-001, AC-11), each rule as the person reads it while typing. */
export const PASSWORD_RULES = [
  { label: 'De 8 a 128 caracteres', isMet: (password: string) => password.length >= 8 && password.length <= 128 },
  { label: 'Letra maiúscula', isMet: (password: string) => /\p{Lu}/u.test(password) },
  { label: 'Letra minúscula', isMet: (password: string) => /\p{Ll}/u.test(password) },
  { label: 'Número', isMet: (password: string) => /\d/.test(password) },
  { label: 'Caractere especial', isMet: (password: string) => /[^\p{L}\d\s]/u.test(password) },
] as const

export function isStrongPassword(password: string) {
  return PASSWORD_RULES.every((rule) => rule.isMet(password))
}

const email = z
  .string({ error: SIGN_UP_MESSAGES.email })
  .transform(normalizeEmail)
  .pipe(z.email({ error: SIGN_UP_MESSAGES.email }).max(254, { error: SIGN_UP_MESSAGES.email }))

/** The full name of who has an account, also when it is corrected (SPEC-018). */
export const personName = z
  .string({ error: SIGN_UP_MESSAGES.name })
  .trim()
  .min(3, { error: SIGN_UP_MESSAGES.name })
  .max(200, { error: SIGN_UP_MESSAGES.name })

/** Whether the features of a sign-up ask for the CRP; undefined while they are not valid themselves. */
function asksCrp(value: unknown) {
  const features = accountFeatures.safeParse((value as { features?: unknown } | undefined)?.features)
  return features.success ? features.data.seesPatients : undefined
}

export const signUpSchema = z
  .object({
    features: accountFeatures,
    name: personName,
    crp: z.string({ error: SIGN_UP_MESSAGES.crp }).trim().nullish(),
    document: z.string({ error: SIGN_UP_MESSAGES.document }).transform(taxDocumentKey).nullish(),
    email,
    password: z
      .string({ error: SIGN_UP_MESSAGES.password })
      .refine(isStrongPassword, { error: SIGN_UP_MESSAGES.password }),
    acceptedTerms: z.literal(true, { error: SIGN_UP_MESSAGES.acceptedTerms }),
  })
  // With `when`, or these two would only be said after every other field is right
  .refine(({ crp }) => typeof crp === 'string' && isCrp(crp.trim()), {
    error: SIGN_UP_MESSAGES.crp,
    path: ['crp'],
    when: ({ value }) => asksCrp(value) === true,
  })
  .refine(({ document }) => typeof document === 'string' && isValidTaxDocument(taxDocumentKey(document)), {
    error: SIGN_UP_MESSAGES.document,
    path: ['document'],
    when: ({ value }) => asksCrp(value) === false,
  })
  // Only the one that identifies this account is kept
  .transform(({ crp, document, ...data }) => ({
    ...data,
    crp: data.features.seesPatients ? (crp ?? null) : null,
    document: data.features.seesPatients ? null : (document ?? null),
  }))

export type SignUpInput = z.input<typeof signUpSchema>
export type SignUpData = z.output<typeof signUpSchema>

export const emailOnlySchema = z.object({ email })
export type EmailOnlyInput = z.input<typeof emailOnlySchema>

export const confirmEmailSchema = z.object({ token: z.string().min(1).max(200) })
export type ConfirmEmailInput = z.input<typeof confirmEmailSchema>

export type ConfirmEmailResult = 'confirmed' | 'expired' | 'invalid'

/**
 * Body of every error answered by the API: a message for the person and, for invalid data, one per field.
 * The key of a nested field is its path with dots, as `guardians.0.name`.
 */
export interface ApiError {
  message: string
  fields?: Record<string, string>
}

/** The first message of each field, as the API and the forms show them. */
export function fieldErrors(error: z.ZodError) {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const field = issue.path.map(String).join('.')
    if (field && !fields[field]) fields[field] = issue.message
  }
  return fields
}

export const AUTH_MESSAGES = {
  signUpSent: (email: string) =>
    `Enviamos um link de confirmação para ${email}. Abra o e-mail para ativar sua conta.`,
  emailConfirmed: 'E-mail confirmado. Agora você já pode entrar.',
  linkExpired: 'Este link expirou. Peça um novo link de confirmação.',
  linkInvalid: 'Este link não é válido. Se você já confirmou seu e-mail, é só entrar.',
  resendSent: (email: string) =>
    `Se houver uma conta aguardando confirmação para ${email}, enviamos um novo link.`,
  invalidData: 'Confira os campos destacados.',
  unexpected: 'Algo deu errado. Tente novamente em instantes.',
} as const

export interface MessageResponse {
  message: string
}

export interface ConfirmEmailResponse {
  result: ConfirmEmailResult
  message: string
}

export type ValidationResult<T> = { success: true; data: T } | { success: false; fields: Record<string, string> }

/** Parses a request body with one of the schemas above, giving the first message of each invalid field. */
export function validate<S extends z.ZodType>(schema: S, value: unknown): ValidationResult<z.output<S>> {
  const result = schema.safeParse(value)
  return result.success ? { success: true, data: result.data } : { success: false, fields: fieldErrors(result.error) }
}
