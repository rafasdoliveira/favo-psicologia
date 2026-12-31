import { z } from 'zod'
import { addDays, addMonths, APPOINTMENT_MESSAGES, daysBetween, formatDateBr, isRealDate, scheduleDate } from './appointments.js'
import { pageFields } from './patients.js'

/** Texts of SPEC-008 (what was received and what is owed), as the psychologist reads them. */
export const BILLING_MESSAGES = {
  period: 'Informe um período de até 366 dias.',
  situation: 'Escolha uma situação válida.',
  order: 'Escolha uma ordem válida.',
  empty: 'Nenhum atendimento neste período.',
  emptySituation: 'Nenhum atendimento com esta situação neste período.',
  nothingDue: 'Nenhum pagamento pendente.',
  appointments: (count: number) => (count === 1 ? '1 atendimento' : `${count} atendimentos`),
  paid: (count: number) => (count === 1 ? '1 atendimento pago' : `${count} atendimentos pagos`),
  /** The title of the list, by how many are in it. */
  inPeriod: (count: number) => (count === 1 ? '1 atendimento no período' : `${count} atendimentos no período`),
  withoutFee: (count: number) =>
    count === 1 ? '1 atendimento sem valor informado.' : `${count} atendimentos sem valor informado.`,
} as const

export const MAX_BILLING_DAYS = 366

/** Where the payment of an appointment stands: `due` has already started, `upcoming` has not. */
export const SITUATIONS = ['paid', 'due', 'upcoming', 'cancelled'] as const
export type Situation = (typeof SITUATIONS)[number]

export const SITUATION_LABELS: Record<Situation, string> = {
  paid: 'Pago',
  due: 'Pendente',
  upcoming: 'A realizar',
  cancelled: 'Cancelado',
}

/** By the date of the session. */
export const BILLING_ORDERS = ['oldest', 'newest'] as const

/** The first and the last day of a month (YYYY-MM). */
export function monthPeriod(month: string) {
  const from = `${month}-01`
  return { from, to: addDays(addMonths(from, 1), -1) }
}

/** "01/12/2026 a 15/12/2026". */
export function formatPeriod({ from, to }: { from: string; to: string }) {
  return `${formatDateBr(from)} a ${formatDateBr(to)}`
}

const filters = {
  from: scheduleDate(APPOINTMENT_MESSAGES.date).optional(),
  to: scheduleDate(APPOINTMENT_MESSAGES.date).optional(),
  patientId: z
    .string({ error: APPOINTMENT_MESSAGES.patient })
    .optional()
    .transform((value) => value || null),
}

/** All time only for one patient; otherwise both days, in order and at most 366 days apart (AC-18). */
function checkPeriod(query: { from?: string; to?: string; patientId: string | null }, context: z.RefinementCtx) {
  const { from, to } = query
  if (from === undefined && to === undefined && query.patientId) return
  // A date that is not real has its own message
  if ((from !== undefined && !isRealDate(from)) || (to !== undefined && !isRealDate(to))) return
  if (from !== undefined && to !== undefined && from <= to && daysBetween(from, to) < MAX_BILLING_DAYS) return
  context.addIssue({ code: 'custom', path: ['to'], message: BILLING_MESSAGES.period })
}

export const billingSummaryQuerySchema = z.object(filters).superRefine(checkPeriod)

export const billingListQuerySchema = z
  .object({
    ...filters,
    situation: z.enum(SITUATIONS, { error: BILLING_MESSAGES.situation }).optional(),
    order: z.enum(BILLING_ORDERS, { error: BILLING_MESSAGES.order }).default('oldest'),
    ...pageFields,
  })
  .superRefine(checkPeriod)

export type BillingSummaryQuery = z.output<typeof billingSummaryQuerySchema>
export type BillingListQuery = z.output<typeof billingListQuerySchema>

/** Totals in reais, as text with two decimals; the cancelled appointments enter none of them, nor the counts (AC-3). */
export interface BillingSummary {
  received: string
  due: string
  upcoming: string
  /** How many appointments each total adds up: the ones without a fee, or without charge, are in none (SPEC-022, AC-24). */
  counts: { received: number; due: number; upcoming: number }
  appointments: number
  /** Of `appointments`, how many have no fee informed (AC-7). */
  withoutFee: number
}

export interface BillingAppointment {
  id: string
  /** The name shown of the patient. */
  patientName: string
  start: string
  end: string
  fee: string | null
  /** Null for an appointment without a fee or with the fee zero, unless it is cancelled. */
  situation: Situation | null
}

export interface BillingList {
  appointments: BillingAppointment[]
  total: number
  page: number
  size: number
}
