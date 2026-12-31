import { z } from 'zod'
import type { MissedKind } from './care.js'
import { newFee } from './money.js'
import type { PaymentStatus } from './payments.js'
import type { ReminderAnswer } from './reminders.js'

/** Texts of SPEC-005 and SPEC-006, as the psychologist reads them. */
export const APPOINTMENT_MESSAGES = {
  patient: 'Escolha um paciente ativo.',
  date: 'Informe uma data válida.',
  time: 'Informe um horário válido.',
  duration: 'Informe uma duração de 10 a 480 minutos.',
  type: 'Escolha o tipo do atendimento.',
  notes: 'Use até 2.000 caracteres nas observações.',
  frequency: 'Escolha a frequência.',
  count: 'Informe de 2 a 104 sessões.',
  until: 'Informe uma data final até um ano depois da primeira sessão.',
  period: 'Informe um período de até 42 dias.',
  notFound: 'Atendimento não encontrado.',
  overlap: 'Este horário coincide com outro atendimento.',
  /** "A agenda está bloqueada em 31/12/2026 e 07/01/2027." */
  blocked: (days: string[]) => `A agenda está bloqueada em ${listOf(days.map(formatDateBr))}.`,
  created: (count: number) => (count === 1 ? 'Atendimento agendado.' : `${count} atendimentos agendados.`),
  seriesPreview: (count: number, first: string, last: string) =>
    `Serão criados ${count} atendimentos, de ${formatDateBr(first)} a ${formatDateBr(last)}.`,
  scope: 'Escolha se a mudança vale para este ou para os seguintes.',
  alreadyCancelled: 'Este atendimento foi cancelado e não pode ser alterado.',
  revision: 'Recarregue a página e tente de novo.',
  outdated: 'Este atendimento foi alterado em outra aba ou aparelho. Confira os dados atuais antes de salvar de novo.',
  updated: (count: number) => (count === 1 ? 'Atendimento atualizado.' : `${count} atendimentos atualizados.`),
  cancelled: (count: number) => (count === 1 ? 'Atendimento cancelado.' : `${count} atendimentos cancelados.`),
  emptyWeek: 'Nenhum atendimento nesta semana.',
  emptyDay: 'Nenhum atendimento neste dia.',
} as const

export const APPOINTMENT_TYPES = ['session', 'neuropsychological_assessment', 'parent_guidance', 'school_visit'] as const
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number]

export const APPOINTMENT_TYPE_LABELS: Record<AppointmentType, string> = {
  session: 'Atendimento',
  neuropsychological_assessment: 'Avaliação neuropsicológica',
  parent_guidance: 'Orientação parental',
  school_visit: 'Visita escolar',
}

export const FREQUENCIES = ['daily', 'weekly', 'biweekly', 'monthly'] as const
export type Frequency = (typeof FREQUENCIES)[number]

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  daily: 'Diariamente',
  weekly: 'Semanalmente',
  biweekly: 'A cada 2 semanas',
  monthly: 'Mensalmente',
}

export const DEFAULT_DURATION_MINUTES = 50
export const MAX_SERIES_SESSIONS = 104
export const MAX_LIST_DAYS = 42
const SAO_PAULO = 'America/Sao_Paulo'

// ── Dates (YYYY-MM-DD) ─────────────────────────────────────────────────────

function utcDate(date: string) {
  return new Date(`${date}T00:00:00Z`)
}

export function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = utcDate(value)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

export function addDays(date: string, days: number) {
  const next = utcDate(date)
  next.setUTCDate(next.getUTCDate() + days)
  return next.toISOString().slice(0, 10)
}

/** The same day `months` later, or the last day of that month when it is shorter. */
export function addMonths(date: string, months: number) {
  const [year, month, day] = date.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(day, lastDay))
  return first.toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string) {
  return Math.round((utcDate(to).getTime() - utcDate(from).getTime()) / 86_400_000)
}

/** Monday to Sunday of the week of `date` (SPEC-005, AC-12). */
export function weekDays(date: string) {
  const fromMonday = (utcDate(date).getUTCDay() + 6) % 7
  const monday = addDays(date, -fromMonday)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** "a", "a e b" or "a, b e c"; past five, "a, b, c, d, e e mais 2". */
function listOf(items: string[]) {
  const shown = items.length > 5 ? [...items.slice(0, 5), `mais ${items.length - 5}`] : items
  return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} e ${shown[shown.length - 1]}`
}

export function formatDateBr(date: string) {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

// ── Brasília time ──────────────────────────────────────────────────────────

const saoPauloFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: SAO_PAULO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Date and time in Brasília of an instant, whatever the time zone of the device (AC-16). */
export function saoPauloParts(instant: Date | string) {
  const parts = Object.fromEntries(saoPauloFormat.formatToParts(new Date(instant)).map((part) => [part.type, part.value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

function saoPauloOffsetMs(instant: number) {
  const { date, time } = saoPauloParts(new Date(instant))
  return Date.parse(`${date}T${time}:00Z`) - Math.floor(instant / 60_000) * 60_000
}

/** The instant of a date and time read in Brasília (AC-1). */
export function saoPauloInstant(date: string, time: string) {
  const asIfUtc = Date.parse(`${date}T${time}:00Z`)
  // Read twice: the offset of the guess may differ from the offset of the answer around a clock change. A time
  // that never existed (the start of the daylight saving Brazil had until 2019) comes out one hour early
  const guess = asIfUtc - saoPauloOffsetMs(asIfUtc)
  return new Date(asIfUtc - saoPauloOffsetMs(guess))
}

/** The date and time of an instant in Brasília, in milliseconds, to add and subtract them. */
function saoPauloClock(instant: Date | string) {
  const { date, time } = saoPauloParts(instant)
  return Date.parse(`${date}T${time}:00Z`)
}

/** Moves `instant` by the same difference of date and time, in Brasília, as from `from` to `to` (SPEC-006, AC-2). */
export function shiftLike(instant: Date | string, from: Date | string, to: Date | string) {
  const shifted = new Date(saoPauloClock(instant) + saoPauloClock(to) - saoPauloClock(from)).toISOString()
  return saoPauloInstant(shifted.slice(0, 10), shifted.slice(11, 16))
}

// ── Series ─────────────────────────────────────────────────────────────────

export interface Repeat {
  frequency: Frequency
  count?: number | null
  until?: string | null
}

const STEP_DAYS: Record<Exclude<Frequency, 'monthly'>, number> = { daily: 1, weekly: 7, biweekly: 14 }

/**
 * The dates of a series from its first session (AC-2 to AC-5). Stops one past the limit, so a
 * series ending on a date that gives too many sessions can be told apart.
 */
export function seriesDates(first: string, repeat: Repeat) {
  const dates: string[] = []
  const limit = repeat.count ?? MAX_SERIES_SESSIONS + 1
  for (let i = 0; dates.length < limit; i++) {
    const date = repeat.frequency === 'monthly' ? addMonths(first, i) : addDays(first, i * STEP_DAYS[repeat.frequency])
    if (repeat.until && date > repeat.until) break
    dates.push(date)
  }
  return dates
}

/**
 * The sessions of a series under the limits of SPEC-005 (AC-6): from 2 to 104, ending at most one year after
 * the first, the end date after the first; otherwise the field and the message to show.
 */
export function checkSeries(first: string, repeat: Repeat): { dates: string[] } | { field: 'count' | 'until'; message: string } {
  const field = repeat.until ? 'until' : 'count'
  if (repeat.until) {
    if (repeat.until <= first || repeat.until > addMonths(first, 12)) return { field, message: APPOINTMENT_MESSAGES.until }
  } else if (!Number.isInteger(repeat.count) || repeat.count! < 2 || repeat.count! > MAX_SERIES_SESSIONS) {
    return { field, message: APPOINTMENT_MESSAGES.count }
  }
  const dates = seriesDates(first, repeat)
  if (dates.length < 2 || dates.length > MAX_SERIES_SESSIONS) return { field, message: APPOINTMENT_MESSAGES.count }
  if (dates[dates.length - 1] > addMonths(first, 12)) return { field, message: APPOINTMENT_MESSAGES.until }
  return { dates }
}

// ── Schemas ────────────────────────────────────────────────────────────────

/** A year typed by halves, such as 0202, is a real date that the conversion to Brasília time does not take. */
const isScheduleDate = (value: unknown) => isRealDate(value) && value >= '1900-01-01' && value <= '2100-12-31'

export const scheduleDate = (message: string) => z.unknown().refine(isScheduleDate, { error: message }).transform((value) => value as string)

const repeatSchema = z
  .object(
    {
    frequency: z.enum(FREQUENCIES, { error: APPOINTMENT_MESSAGES.frequency }),
    count: z.number({ error: APPOINTMENT_MESSAGES.count }).int({ error: APPOINTMENT_MESSAGES.count }).nullish(),
    until: z.unknown().nullish(),
    },
    { error: APPOINTMENT_MESSAGES.frequency },
  )
  .transform((repeat, context) => {
    if (repeat.until != null && !isRealDate(repeat.until)) {
      context.addIssue({ code: 'custom', path: ['until'], message: APPOINTMENT_MESSAGES.until })
      return z.NEVER
    }
    return { frequency: repeat.frequency, count: repeat.count ?? null, until: (repeat.until as string | null) ?? null }
  })

export const scheduleTime = z.string({ error: APPOINTMENT_MESSAGES.time }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: APPOINTMENT_MESSAGES.time })
const durationMinutes = z
  .number({ error: APPOINTMENT_MESSAGES.duration })
  .int({ error: APPOINTMENT_MESSAGES.duration })
  .min(10, { error: APPOINTMENT_MESSAGES.duration })
  .max(480, { error: APPOINTMENT_MESSAGES.duration })
const type = z.enum(APPOINTMENT_TYPES, { error: APPOINTMENT_MESSAGES.type })
const notesText = z.string({ error: APPOINTMENT_MESSAGES.notes })
const trimmedNotes = (value: string | null | undefined) => (value?.trim() ? value.trim() : null)
const notesFit = (value: string | null) => value === null || value.length <= 2000

export const appointmentSchema = z
  .object({
    patientId: z.string({ error: APPOINTMENT_MESSAGES.patient }).min(1, { error: APPOINTMENT_MESSAGES.patient }),
    date: scheduleDate(APPOINTMENT_MESSAGES.date),
    time: scheduleTime,
    durationMinutes: durationMinutes.default(DEFAULT_DURATION_MINUTES),
    type: type.default('session'),
    notes: notesText.nullish().transform(trimmedNotes).refine(notesFit, { error: APPOINTMENT_MESSAGES.notes }),
    fee: newFee,
    repeat: repeatSchema.nullish().transform((value) => value ?? null),
    allowOverlap: z.boolean().default(false),
    /** Schedules a series without its sessions on blocked days, instead of refusing it (SPEC-030, AC-15). */
    skipBlocked: z.boolean().optional(),
  })
  .superRefine((input, context) => {
    // Without a real date there is no series to check: the date's own message already answers
    if (!input.repeat || !isRealDate(input.date)) return
    const series = checkSeries(input.date, input.repeat)
    if ('field' in series) context.addIssue({ code: 'custom', path: ['repeat', series.field], message: series.message })
  })

/** Only this appointment, or it and the ones of its series that start after it (SPEC-006). */
export const CHANGE_SCOPES = ['this', 'following'] as const
export type ChangeScope = (typeof CHANGE_SCOPES)[number]

export const changeScope = z.enum(CHANGE_SCOPES, { error: APPOINTMENT_MESSAGES.scope })

/**
 * A change of an appointment (SPEC-006). Every field is required, without the defaults of a new appointment: a
 * field left out would silently reset the duration or erase the notes.
 */
export const appointmentChangeSchema = z.object({
  date: scheduleDate(APPOINTMENT_MESSAGES.date),
  time: scheduleTime,
  durationMinutes,
  type,
  notes: notesText.nullable().transform(trimmedNotes).refine(notesFit, { error: APPOINTMENT_MESSAGES.notes }),
  scope: changeScope,
  /** The one of the appointment as it was opened: a newer one refuses the change (#44). */
  revision: z.int({ error: APPOINTMENT_MESSAGES.revision }).min(1, { error: APPOINTMENT_MESSAGES.revision }),
  allowOverlap: z.boolean().default(false),
})

export const appointmentCancelSchema = z.object({ scope: changeScope })

export const appointmentListQuerySchema = z
  .object({
    from: scheduleDate(APPOINTMENT_MESSAGES.date),
    to: scheduleDate(APPOINTMENT_MESSAGES.date),
    patientId: z
      .string({ error: APPOINTMENT_MESSAGES.patient })
      .optional()
      .transform((value) => value || null),
  })
  // Without two real dates the period is not checked: their own messages already answer
  .refine((query) => !isRealDate(query.from) || !isRealDate(query.to) || (query.from <= query.to && daysBetween(query.from, query.to) < MAX_LIST_DAYS), {
    path: ['to'],
    error: APPOINTMENT_MESSAGES.period,
  })

export type AppointmentInput = z.input<typeof appointmentSchema>
export type AppointmentData = z.output<typeof appointmentSchema>
export type AppointmentChangeInput = z.input<typeof appointmentChangeSchema>
export type AppointmentChangeData = z.output<typeof appointmentChangeSchema>
export type AppointmentCancelData = z.output<typeof appointmentCancelSchema>
export type AppointmentListQuery = z.output<typeof appointmentListQuerySchema>

// ── Contract of the routes ─────────────────────────────────────────────────

export type AppointmentStatus = 'scheduled' | 'cancelled'

export interface Appointment {
  id: string
  patientId: string
  /** The name shown of the patient: the social name when there is one. */
  patientName: string
  start: string
  end: string
  durationMinutes: number
  type: AppointmentType
  status: AppointmentStatus
  seriesId: string | null
  /** In reais, with two decimals ("180.00"); null when not informed (SPEC-007). */
  fee: string | null
  paymentStatus: PaymentStatus
  /** The day it was paid (YYYY-MM-DD); kept when a paid appointment is cancelled. */
  paidOn: string | null
  /** The patient did not come to the session, with or without notice (SPEC-025). */
  missed: MissedKind | null
  notes: string | null
  /** Goes up at each change of the date, time, duration, type or notes; the fee and the payment leave it. */
  revision: number
  /** The progress note of the session; null when there is none, or it belongs to someone else (SPEC-011). */
  progressNoteId: string | null
  /** She said that the receipt of this payment was issued (SPEC-029). */
  receiptIssued: boolean
  /** How many of the following scheduled sessions of the series have the receipt issued. */
  followingReceiptsIssued: number
  /** What the patient, or the guardian, answered to the reminder of this time (SPEC-031). */
  reminderAnswer: ReminderAnswer | null
  /** Not cancelled nor missed, without a progress note, in a record that is not another psychologist's (SPEC-023, AC-29). */
  needsNote: boolean
}

export type AppointmentSummary = Omit<Appointment, 'notes' | 'revision' | 'progressNoteId' | 'receiptIssued' | 'followingReceiptsIssued'>

export interface AppointmentList {
  appointments: AppointmentSummary[]
}

export interface AppointmentsCreated {
  appointments: AppointmentSummary[]
}

/** The answer to a change or a cancellation: the appointment as it is now and how many were changed, it included. */
export interface AppointmentChanged {
  appointment: Appointment
  changed: number
}

/** One session being scheduled that clashes with an appointment already in the schedule (AC-7). */
export interface AppointmentConflict {
  start: string
  appointment: { id: string; start: string; end: string; patientName: string }
}

/** The 409 of a time inside a block: the days in Brasília, without repeating one (SPEC-030, AC-14). */
export interface AppointmentBlocked {
  message: string
  blocked: string[]
}

export interface AppointmentOverlap {
  message: string
  conflicts: AppointmentConflict[]
}
