import { z } from 'zod'
import { normalizeEmail } from './auth.js'

/** Texts of SPEC-004 (register patients and their guardians), as the screens show them. */
export const PATIENT_MESSAGES = {
  name: 'Informe o nome completo.',
  birthDate: 'Informe a data de nascimento.',
  birthDateInvalid: 'Informe uma data de nascimento válida.',
  phone: 'Informe um telefone com DDD.',
  email: 'Informe um e-mail válido.',
  cpf: 'Informe um CPF válido.',
  cpfTaken: 'Já existe um paciente com este CPF.',
  guardianName: 'Informe o nome do responsável.',
  relationship: 'Informe o parentesco.',
  remindersEmail: 'Informe o e-mail de quem vai receber os lembretes.',
  guardianRequired: 'Cadastre ao menos um responsável para paciente menor de 18 anos.',
  tooManyGuardians: 'Informe até 4 responsáveis.',
  socialName: 'Informe um nome social de até 200 caracteres.',
  search: 'Informe uma busca de até 200 caracteres.',
  status: 'Informe um filtro de situação válido.',
  size: 'Informe um tamanho de página de 1 a 100.',
  page: 'Informe uma página válida.',
  notFound: 'Paciente não encontrado.',
  created: 'Paciente cadastrado.',
  updated: 'Dados do paciente atualizados.',
  deactivated: 'Paciente marcado como inativo.',
  reactivated: 'Paciente reativado.',
  noPatients: 'Você ainda não cadastrou pacientes.',
  onlyInactive: 'Nenhum paciente ativo. Marque "Mostrar inativos" para ver os demais.',
  noMatch: (search: string) => `Nenhum paciente encontrado para "${search}".`,
  confirmDeactivate: (name: string) =>
    `Marcar ${name} como inativo? O cadastro continua guardado e você pode reativá-lo depois.`,
} as const

export const MAX_GUARDIANS = 4
export const ADULT_AGE = 18
const MAX_AGE = 120

/** The date (YYYY-MM-DD) in São Paulo at `now`: "today" for the age of a patient (SPEC-004, AC-20). */
export function todayInSaoPaulo(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now)
}

/** Whole years from `birthDate` to `today`, both YYYY-MM-DD; the birthday counts on its own day. */
export function ageOn(birthDate: string, today: string) {
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}

/** Lowercase and without accents, to search and sort names (SPEC-004, AC-4, AC-5). */
export function searchKey(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
}

export function isValidCpf(digits: string) {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false
  const check = (length: number) => {
    const sum = digits.slice(0, length).split('').reduce((total, digit, i) => total + Number(digit) * (length + 1 - i), 0)
    return ((sum * 10) % 11) % 10
  }
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10])
}

export function formatPhone(digits: string) {
  const local = digits.slice(2)
  return `(${digits.slice(0, 2)}) ${local.slice(0, -4)}-${local.slice(-4)}`
}

export function formatCpf(digits: string) {
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
}

function isRealDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

function isValidBirthDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isRealDate(value)) return false
  const today = todayInSaoPaulo()
  const oldest = `${Number(today.slice(0, 4)) - MAX_AGE}${today.slice(4)}`
  return value <= today && value >= oldest
}

export const digitsOf = (value: string) => value.replace(/\D/g, '')
const blankToNull = (value: string | null | undefined) => (value?.trim() ? value.trim() : null)
export const isPhone = (digits: string) => /^[1-9][1-9]\d{8,9}$/.test(digits)

const socialName = z
  .string({ error: PATIENT_MESSAGES.socialName })
  .nullish()
  .transform((value) => blankToNull(value))
  .refine((value) => value === null || value.length <= 200, { error: PATIENT_MESSAGES.socialName })

const optionalPhone = z
  .string({ error: PATIENT_MESSAGES.phone })
  .nullish()
  .transform((value) => (value ? digitsOf(value) : null) || null)
  .refine((value) => value === null || isPhone(value), { error: PATIENT_MESSAGES.phone })

const requiredPhone = z
  .string({ error: PATIENT_MESSAGES.phone })
  .transform(digitsOf)
  .refine(isPhone, { error: PATIENT_MESSAGES.phone })

const email = z
  .string()
  .nullish()
  .transform((value) => (blankToNull(value) ? normalizeEmail(value!) : null))
  .refine((value) => value === null || z.email().max(254).safeParse(value).success, { error: PATIENT_MESSAGES.email })

const guardianSchema = z.object({
  name: z
    .string({ error: PATIENT_MESSAGES.guardianName })
    .trim()
    .min(3, { error: PATIENT_MESSAGES.guardianName })
    .max(200, { error: PATIENT_MESSAGES.guardianName }),
  relationship: z
    .string({ error: PATIENT_MESSAGES.relationship })
    .trim()
    .min(2, { error: PATIENT_MESSAGES.relationship })
    .max(50, { error: PATIENT_MESSAGES.relationship }),
  phone: requiredPhone,
  email,
})

/** If there is an e-mail of who receives the reminders today: the patient or, for a minor, a guardian (SPEC-031, AC-3). */
export function hasReminderRecipient({ birthDate, email, guardians }: { birthDate: string; email: string | null; guardians: { email: string | null }[] }) {
  if (ageOn(birthDate, todayInSaoPaulo()) >= ADULT_AGE) return email !== null
  return guardians.some((guardian) => guardian.email !== null)
}

/** A patient and their guardians, as registered or edited (SPEC-004). Unknown keys, such as an account id, are dropped (AC-15). */
export const patientSchema = z
  .object({
    name: z
      .string({ error: PATIENT_MESSAGES.name })
      .trim()
      .min(3, { error: PATIENT_MESSAGES.name })
      .max(200, { error: PATIENT_MESSAGES.name }),
    socialName,
    birthDate: z
      .string({ error: PATIENT_MESSAGES.birthDate })
      .min(1, { error: PATIENT_MESSAGES.birthDate })
      .refine(isValidBirthDate, { error: PATIENT_MESSAGES.birthDateInvalid }),
    // Required for an adult only: checked below, once the age is known
    phone: optionalPhone,
    email,
    cpf: z
      .string()
      .nullish()
      .transform((value) => (value ? digitsOf(value) : null) || null)
      .refine((value) => value === null || isValidCpf(value), { error: PATIENT_MESSAGES.cpf }),
    guardians: z.array(guardianSchema).max(MAX_GUARDIANS, { error: PATIENT_MESSAGES.tooManyGuardians }).default([]),
    /** Left out of a change, the choice stays as it is: who receives may have stopped the reminders meanwhile (SPEC-031, AC-4). */
    acceptsReminders: z.boolean().optional(),
  })
  .superRefine((patient, context) => {
    // The age only matters once the date itself is valid
    if (!isValidBirthDate(patient.birthDate)) return
    const underage = ageOn(patient.birthDate, todayInSaoPaulo()) < ADULT_AGE
    if (!underage && !patient.phone) {
      context.addIssue({ code: 'custom', path: ['phone'], message: PATIENT_MESSAGES.phone })
    }
    if (underage && patient.guardians.length === 0) {
      context.addIssue({ code: 'custom', path: ['guardians'], message: PATIENT_MESSAGES.guardianRequired })
    }
    if (patient.acceptsReminders && !hasReminderRecipient(patient)) {
      context.addIssue({ code: 'custom', path: ['acceptsReminders'], message: PATIENT_MESSAGES.remindersEmail })
    }
  })

export type PatientInput = z.input<typeof patientSchema>
export type PatientData = z.output<typeof patientSchema>

const wholeNumber = (message: string, min: number, max: number, fallback: number) =>
  z
    .string({ error: message })
    .optional()
    .transform((value, context) => {
      if (value === undefined || value === '') return fallback
      const number = /^\d+$/.test(value) ? Number(value) : Number.NaN
      if (Number.isInteger(number) && number >= min && number <= max) return number
      context.addIssue({ code: 'custom', message })
      return z.NEVER
    })

/** The sizes a list offers, the first one at first (#125); the API also takes any size from 1 to 100. */
export const PAGE_SIZES = [10, 20, 50] as const
export type PageSize = (typeof PAGE_SIZES)[number]
export const DEFAULT_PAGE_SIZE: PageSize = PAGE_SIZES[0]

/** The page of a list and how many it has, as they come in the URL. */
export const pageFields = {
  // Past a million pages there is nothing to show: the cap keeps the offset sent to the database small
  page: wholeNumber(PATIENT_MESSAGES.page, 1, 1_000_000, 1),
  size: wholeNumber(PATIENT_MESSAGES.size, 1, 100, DEFAULT_PAGE_SIZE),
}

export const patientListQuerySchema = z.object({
  search: z
    .string({ error: PATIENT_MESSAGES.search })
    .optional()
    .transform((value) => value?.trim() ?? '')
    .refine((value) => value.length <= 200, { error: PATIENT_MESSAGES.search }),
  status: z.enum(['active', 'all'], { error: PATIENT_MESSAGES.status }).default('active'),
  ...pageFields,
})

export type PatientListQuery = z.output<typeof patientListQuerySchema>

export const patientStatusSchema = z.object({ active: z.boolean() })

export interface Guardian {
  name: string
  relationship: string
  phone: string
  email: string | null
}

export interface PatientSummary {
  id: string
  name: string
  socialName: string | null
  /** The social name when there is one, otherwise the full name (AC-3). */
  displayName: string
  age: number
  phone: string | null
  active: boolean
  /** For an underage patient without a phone, who to call (AC-4). */
  firstGuardian: Pick<Guardian, 'name' | 'phone'> | null
}

export interface PatientList {
  patients: PatientSummary[]
  total: number
  page: number
  size: number
}

export interface Patient extends PatientSummary {
  birthDate: string
  email: string | null
  cpf: string | null
  createdAt: string
  /** When the reminders by e-mail were accepted; null when they are not (SPEC-031). */
  remindersAcceptedAt: string | null
  guardians: Guardian[]
  /** The start of the first session held, the cancelled ones left out (SPEC-022, AC-15). */
  firstAppointmentAt: string | null
  /** The next scheduled session, which has not started (SPEC-022, AC-18). */
  nextAppointment: { id: string; start: string } | null
}

export interface PatientCreated {
  id: string
}
