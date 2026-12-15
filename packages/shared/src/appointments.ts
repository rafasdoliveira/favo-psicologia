import { z } from 'zod'

/** Texts of SPEC-005, as the psychologist reads them. */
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
  created: (count: number) => (count === 1 ? 'Atendimento agendado.' : `${count} atendimentos agendados.`),
  seriesPreview: (count: number, first: string, last: string) =>
    `Serão criados ${count} atendimentos, de ${formatDateBr(first)} a ${formatDateBr(last)}.`,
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
  // Read twice: the offset of the guess may differ from the offset of the answer around a clock change
  const guess = asIfUtc - saoPauloOffsetMs(asIfUtc)
  return new Date(asIfUtc - saoPauloOffsetMs(guess))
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

// ── Schemas ────────────────────────────────────────────────────────────────

const date = (message: string) => z.unknown().refine(isRealDate, { error: message }).transform((value) => value as string)

const repeatSchema = z
  .object({
    frequency: z.enum(FREQUENCIES, { error: APPOINTMENT_MESSAGES.frequency }),
    count: z.number({ error: APPOINTMENT_MESSAGES.count }).int({ error: APPOINTMENT_MESSAGES.count }).nullish(),
    until: z.unknown().nullish(),
  })
  .transform((repeat, context) => {
    if (repeat.until != null && !isRealDate(repeat.until)) {
      context.addIssue({ code: 'custom', path: ['until'], message: APPOINTMENT_MESSAGES.until })
      return z.NEVER
    }
    return { frequency: repeat.frequency, count: repeat.count ?? null, until: (repeat.until as string | null) ?? null }
  })

export const appointmentSchema = z
  .object({
    patientId: z.string({ error: APPOINTMENT_MESSAGES.patient }).min(1, { error: APPOINTMENT_MESSAGES.patient }),
    date: date(APPOINTMENT_MESSAGES.date),
    time: z.string({ error: APPOINTMENT_MESSAGES.time }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: APPOINTMENT_MESSAGES.time }),
    durationMinutes: z
      .number({ error: APPOINTMENT_MESSAGES.duration })
      .int({ error: APPOINTMENT_MESSAGES.duration })
      .min(10, { error: APPOINTMENT_MESSAGES.duration })
      .max(480, { error: APPOINTMENT_MESSAGES.duration })
      .default(DEFAULT_DURATION_MINUTES),
    type: z.enum(APPOINTMENT_TYPES, { error: APPOINTMENT_MESSAGES.type }).default('session'),
    notes: z
      .string({ error: APPOINTMENT_MESSAGES.notes })
      .nullish()
      .transform((value) => (value?.trim() ? value.trim() : null))
      .refine((value) => value === null || value.length <= 2000, { error: APPOINTMENT_MESSAGES.notes }),
    repeat: repeatSchema.nullish().transform((value) => value ?? null),
    allowOverlap: z.boolean().default(false),
  })
  .superRefine((input, context) => {
    const repeat = input.repeat
    if (!repeat) return
    if (repeat.until === null) {
      if (repeat.count === null || repeat.count < 2 || repeat.count > MAX_SERIES_SESSIONS) {
        context.addIssue({ code: 'custom', path: ['repeat', 'count'], message: APPOINTMENT_MESSAGES.count })
      }
      return
    }
    if (repeat.until <= input.date || repeat.until > addMonths(input.date, 12)) {
      context.addIssue({ code: 'custom', path: ['repeat', 'until'], message: APPOINTMENT_MESSAGES.until })
      return
    }
    const sessions = seriesDates(input.date, { ...repeat, count: null }).length
    if (sessions < 2 || sessions > MAX_SERIES_SESSIONS) {
      context.addIssue({ code: 'custom', path: ['repeat', 'until'], message: APPOINTMENT_MESSAGES.count })
    }
  })

export const appointmentListQuerySchema = z
  .object({
    from: date(APPOINTMENT_MESSAGES.date),
    to: date(APPOINTMENT_MESSAGES.date),
    patientId: z
      .string()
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
  notes: string | null
}

export type AppointmentSummary = Omit<Appointment, 'notes'>

export interface AppointmentList {
  appointments: AppointmentSummary[]
}

export interface AppointmentsCreated {
  appointments: AppointmentSummary[]
}

/** One session being scheduled that clashes with an appointment already in the schedule (AC-7). */
export interface AppointmentConflict {
  start: string
  appointment: { id: string; start: string; end: string; patientName: string }
}

export interface AppointmentOverlap {
  message: string
  conflicts: AppointmentConflict[]
}
