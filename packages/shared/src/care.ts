import { z } from 'zod'
import { APPOINTMENT_MESSAGES, formatDateBr, isRealDate, scheduleDate } from './appointments.js'
import { amount, formatAmount } from './money.js'
import { todayInSaoPaulo } from './patients.js'
import { storableText } from './text.js'

/** Texts of SPEC-025 (the care of a patient, from the contract to the closing), as the psychologist reads them. */
export const CARE_MESSAGES = {
  choice: 'Escolha uma opção.',
  date: 'Informe uma data válida, até hoje.',
  reviewOn: 'Informe uma data válida ou deixe em branco.',
  notice: 'Use até 100 caracteres.',
  professional: 'Use até 200 caracteres.',
  textLimit: 'Use até 5.000 caracteres.',
  demand: 'Escreva o que trouxe a pessoa ao atendimento.',
  goals: 'Escreva os objetivos do trabalho.',
  referralReason: 'Escreva o motivo do encaminhamento.',
  summary: 'Escreva a síntese do encerramento.',
  reload: 'Recarregue a página e tente de novo.',
  notYours: 'Somente quem acompanha o paciente pode ver o acompanhamento.',
  unchanged: 'Nada foi alterado.',
  outdated: 'O acompanhamento foi alterado em outra aba ou aparelho. Copie o que digitou e recarregue a página.',
  closed: 'O acompanhamento está encerrado. Retome para registrar.',
  alreadySaved: 'Este encaminhamento já foi salvo. Copie o que digitou e recarregue a página.',
  contractSaved: 'Contrato registrado.',
  goalsSaved: 'Objetivos salvos.',
  referralSaved: 'Encaminhamento registrado.',
  closingSaved: 'Acompanhamento encerrado.',
  resumed: 'Acompanhamento retomado.',
  leave: 'O que foi digitado será perdido.',
  noContract: 'Nenhum contrato registrado.',
  noGoals: 'Nenhum objetivo definido.',
  contractOnMissed: (charged: boolean) => `No contrato, a falta sem aviso ${charged ? '' : 'não '}é cobrada.`,
  absences: (count: number) => {
    if (count === 0) return 'Nenhuma falta'
    return count === 1 ? '1 falta' : `${count} faltas`
  },
} as const

export const CONTRACT_FORMS = ['written', 'verbal'] as const
export type ContractForm = (typeof CONTRACT_FORMS)[number]
export const CONTRACT_FORM_LABELS: Record<ContractForm, string> = { written: 'Escrito', verbal: 'Verbal' }

export const CARE_FREQUENCIES = ['weekly', 'twice_weekly', 'biweekly', 'monthly', 'variable'] as const
export type CareFrequency = (typeof CARE_FREQUENCIES)[number]
export const CARE_FREQUENCY_LABELS: Record<CareFrequency, string> = {
  weekly: 'Semanal',
  twice_weekly: 'Duas vezes por semana',
  biweekly: 'Quinzenal',
  monthly: 'Mensal',
  variable: 'Sem frequência fixa',
}

export const CARE_MODALITIES = ['in_person', 'online', 'hybrid'] as const
export type CareModality = (typeof CARE_MODALITIES)[number]
export const CARE_MODALITY_LABELS: Record<CareModality, string> = { in_person: 'Presencial', online: 'Online', hybrid: 'Presencial e online' }

export const REFERRAL_AREAS = [
  'psychiatry',
  'neurology',
  'pediatrics',
  'speech_therapy',
  'occupational_therapy',
  'psychopedagogy',
  'psychology',
  'social_work',
  'other',
] as const
export type ReferralArea = (typeof REFERRAL_AREAS)[number]
export const REFERRAL_AREA_LABELS: Record<ReferralArea, string> = {
  psychiatry: 'Psiquiatria',
  neurology: 'Neurologia',
  pediatrics: 'Pediatria',
  speech_therapy: 'Fonoaudiologia',
  occupational_therapy: 'Terapia ocupacional',
  psychopedagogy: 'Psicopedagogia',
  psychology: 'Psicologia',
  social_work: 'Assistência social',
  other: 'Outra área',
}

export const CLOSING_REASONS = ['goals_reached', 'patient_decision', 'referred', 'psychologist_decision', 'other'] as const
export type ClosingReason = (typeof CLOSING_REASONS)[number]
export const CLOSING_REASON_LABELS: Record<ClosingReason, string> = {
  goals_reached: 'Objetivos alcançados',
  patient_decision: 'Decisão do paciente ou responsável',
  referred: 'Encaminhamento para outro profissional',
  psychologist_decision: 'Decisão do profissional',
  other: 'Outro motivo',
}

// ── Schemas ────────────────────────────────────────────────────────────────

const MAX_TEXT = 5_000

const choice = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values, { error: CARE_MESSAGES.choice })
const pastDate = scheduleDate(CARE_MESSAGES.date).refine((date) => date <= todayInSaoPaulo(), { error: CARE_MESSAGES.date })
const version = z.int({ error: CARE_MESSAGES.reload }).min(0, { error: CARE_MESSAGES.reload })

const requiredText = (message: string) =>
  z
    .string({ error: message })
    .transform((text) => storableText(text).trim())
    .refine((text) => text !== '', { error: message })
    .refine((text) => text.length <= MAX_TEXT, { error: CARE_MESSAGES.textLimit })

const optionalText = (max: number, message: string) =>
  z
    .string({ error: message })
    .nullish()
    .transform((text) => storableText(text ?? '').trim() || null)
    .refine((text) => text === null || text.length <= max, { error: message })

/** What was agreed, over the version it was read in: 0 for the first one. */
export const contractSchema = z.object({
  version,
  form: choice(CONTRACT_FORMS),
  date: pastDate,
  fee: amount,
  frequency: choice(CARE_FREQUENCIES),
  modality: choice(CARE_MODALITIES),
  missedCharged: z.boolean({ error: CARE_MESSAGES.choice }),
  notice: optionalText(100, CARE_MESSAGES.notice),
  other: optionalText(MAX_TEXT, CARE_MESSAGES.textLimit),
})

export const goalsSchema = z.object({
  version,
  demand: requiredText(CARE_MESSAGES.demand),
  goals: requiredText(CARE_MESSAGES.goals),
  reviewOn: z
    .unknown()
    .transform((value) => value || null)
    .refine((value) => value === null || isRealDate(value), { error: CARE_MESSAGES.reviewOn })
    .transform((value) => value as string | null),
})

export const referralSchema = z.object({
  /** Made by the screen, so a save repeated after a network failure is the same referral. */
  id: z.guid({ error: CARE_MESSAGES.reload }).toLowerCase(),
  area: choice(REFERRAL_AREAS),
  date: pastDate,
  professional: optionalText(200, CARE_MESSAGES.professional),
  reason: requiredText(CARE_MESSAGES.referralReason),
  continues: z.boolean({ error: CARE_MESSAGES.choice }),
})

export const closingSchema = z.object({
  reason: choice(CLOSING_REASONS),
  date: pastDate,
  summary: requiredText(CARE_MESSAGES.summary),
  cancelUpcoming: z.boolean({ error: CARE_MESSAGES.choice }),
})

/** She decides the charge, whatever the contract says. */
export const missedSchema = z.object({
  notified: z.boolean({ error: CARE_MESSAGES.choice }),
  charge: z.boolean({ error: CARE_MESSAGES.choice }),
})

export type ContractInput = z.input<typeof contractSchema>
export type ContractData = z.output<typeof contractSchema>
export type GoalsInput = z.input<typeof goalsSchema>
export type GoalsData = z.output<typeof goalsSchema>
export type ReferralInput = z.input<typeof referralSchema>
export type ReferralData = z.output<typeof referralSchema>
export type ClosingInput = z.input<typeof closingSchema>
export type ClosingData = z.output<typeof closingSchema>
export type MissedData = z.output<typeof missedSchema>

// ── Contract of the routes ─────────────────────────────────────────────────

export interface ContractVersion extends ContractData {
  savedAt: string
}

export interface GoalsVersion extends GoalsData {
  savedAt: string
}

export interface Referral extends ReferralData {
  savedAt: string
}

export interface CareClosing extends Omit<ClosingData, 'cancelUpcoming'> {
  savedAt: string
  /** When the care was resumed; null while it is closed. */
  resumedAt: string | null
}

export interface MissedSession {
  appointmentId: string
  start: string
  notified: boolean
  /** With a fee above zero, null when none was informed. */
  charged: boolean | null
}

/** The care of a patient, in one answer. The versions, and what else is a list, come from the oldest to the newest. */
export interface Care {
  /** If the patient is among the active ones. */
  active: boolean
  /** The start of the first session done. */
  firstSession: string | null
  contracts: ContractVersion[]
  goals: GoalsVersion[]
  referrals: Referral[]
  /** The last one is in force while it was not resumed. */
  closings: CareClosing[]
  missed: MissedSession[]
  /** Sessions done without a progress note, and the most recent one. */
  withoutNote: { total: number; latest: { appointmentId: string; start: string } | null }
  /** What has started and was not paid. */
  due: { amount: string; appointments: number }
}

/** The version in force: undefined before the first one. */
export function currentVersion<T extends { version: number }>(versions: T[]) {
  return versions.at(-1)
}

/** The closing in force; undefined while the care goes on. */
export function currentClosing(closings: CareClosing[]) {
  const last = closings.at(-1)
  return last && last.resumedAt === null ? last : undefined
}

// ── What the history says ──────────────────────────────────────────────────

const SESSIONS: Record<CareFrequency, string> = {
  weekly: 'semanais',
  twice_weekly: 'duas vezes por semana',
  biweekly: 'quinzenais',
  monthly: 'mensais',
  variable: 'sem frequência fixa',
}
const HELD: Record<CareModality, string> = { in_person: 'presenciais', online: 'online', hybrid: 'presenciais e online' }

/** "Escrito. Sessões semanais e presenciais, R$ 180,00." */
export function contractSummary({ form, frequency, modality, fee }: ContractData) {
  const plain = ['weekly', 'biweekly', 'monthly'].includes(frequency) && modality !== 'hybrid'
  return `${CONTRACT_FORM_LABELS[form]}. Sessões ${SESSIONS[frequency]}${plain ? ' e ' : ', '}${HELD[modality]}, ${formatAmount(fee)}.`
}

/** "Escrito, 30/12/2026. R$ 180,00 por sessão, semanal." */
export function contractStep({ form, date, fee, frequency }: ContractData) {
  return `${CONTRACT_FORM_LABELS[form]}, ${formatDateBr(date)}. ${formatAmount(fee)} por sessão, ${CARE_FREQUENCY_LABELS[frequency].toLowerCase()}.`
}

/** "Encaminhamento para psiquiatria" */
export function referralTitle({ area }: Pick<Referral, 'area'>) {
  return `Encaminhamento para ${REFERRAL_AREA_LABELS[area].toLowerCase()}`
}

// ── Missed session ─────────────────────────────────────────────────────────

export const MISSED_KINDS = ['unnotified', 'notified'] as const
export type MissedKind = (typeof MISSED_KINDS)[number]
export const MISSED_LABELS: Record<MissedKind, string> = { unnotified: 'Faltou sem aviso', notified: 'Faltou com aviso' }

export const MISSED_MESSAGES = {
  saved: 'Falta registrada.',
  undone: 'Falta desfeita.',
  notStarted: 'Este atendimento ainda não começou.',
  undoFirst: 'Desfaça a falta para alterar o atendimento.',
  cancelled: APPOINTMENT_MESSAGES.alreadyCancelled,
} as const
