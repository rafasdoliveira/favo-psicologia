import { z } from 'zod'
import { addDays, APPOINTMENT_MESSAGES, daysBetween, formatDateBr, isRealDate, MAX_LIST_DAYS, saoPauloInstant, saoPauloParts, scheduleDate, scheduleTime } from './appointments.js'
import { todayInSaoPaulo } from './patients.js'

/** Texts of SPEC-030 (blocks of the schedule), as the psychologist reads them. */
export const BLOCK_MESSAGES = {
  reason: 'Escolha o motivo.',
  toBeforeFrom: 'Informe uma data final igual ou depois da inicial.',
  tooLong: 'Bloqueie até 366 dias de cada vez.',
  over: 'Este período já passou.',
  weeklyTooLong: 'Para repetir toda semana, escolha até 7 dias.',
  time: 'Informe um horário válido.',
  end: 'Informe um fim depois do início.',
  sessions: 'Escolha o que fazer com os atendimentos do período.',
  sessionsChanged: 'Os atendimentos do período mudaram. Confira antes de continuar.',
  notFound: 'Bloqueio não encontrado.',
  removed: 'Horário desbloqueado.',
  inPeriod: (count: number) => (count === 1 ? '1 atendimento no período' : `${count} atendimentos no período`),
  question: (count: number) => (count === 1 ? 'O que fazer com o atendimento?' : `O que fazer com os ${count} atendimentos?`),
  keep: (count: number) => (count === 1 ? 'Manter o atendimento' : `Manter os ${count}`),
  notUndone: 'Os atendimentos cancelados não podem ser reativados, nem ao desbloquear. Quem tem e-mail recebe o aviso.',
  weekly: 'Repete toda semana, sem data para acabar. Para parar, desbloqueie na agenda.',
  /** "Férias bloqueadas. 2 atendimentos cancelados." */
  saved: (reason: BlockReason, action: SessionsAction | null, count: number) => {
    const done = reason === 'vacation' ? 'Férias bloqueadas.' : 'Horário bloqueado.'
    if (!action || count === 0) return done
    const what = action === 'cancel' ? 'cancelado' : 'mantido'
    return `${done} ${count === 1 ? `1 atendimento ${what}` : `${count} atendimentos ${what}s`}.`
  },
} as const

export const BLOCK_REASONS = ['vacation', 'holiday', 'course', 'personal', 'other'] as const
export type BlockReason = (typeof BLOCK_REASONS)[number]

export const BLOCK_REASON_LABELS: Record<BlockReason, string> = {
  vacation: 'Férias',
  holiday: 'Feriado',
  course: 'Curso ou evento',
  personal: 'Compromisso pessoal',
  other: 'Outro',
}

export const MAX_BLOCK_DAYS = 366

/** When a block applies: whole days, or the same hours on each day from `from` to `to`, once or every week. */
export interface BlockPeriod {
  from: string
  to: string
  /** Null, like `endTime`, for the whole day. */
  startTime: string | null
  endTime: string | null
  /** Repeats every seven days from `from` on, without an end. */
  weekly: boolean
}

export function isBlockedDay(block: BlockPeriod, day: string) {
  if (day < block.from) return false
  if (!block.weekly) return day <= block.to
  return daysBetween(block.from, day) % 7 <= daysBetween(block.from, block.to)
}

/** The first day in Brasília on which the block takes a part of the session; one ending as the other starts takes none. */
export function blockedDayOf(block: BlockPeriod, start: Date, end: Date): string | null {
  const last = saoPauloParts(new Date(end.getTime() - 1)).date
  for (let day = saoPauloParts(start).date; day <= last; day = addDays(day, 1)) {
    if (!isBlockedDay(block, day)) continue
    if (block.startTime === null || block.endTime === null) return day
    if (saoPauloInstant(day, block.startTime) < end && saoPauloInstant(day, block.endTime) > start) return day
  }
  return null
}

/** "31/12/2026", "De 31/12/2026 a 08/01/2027" or, for the ones that repeat, "Toda semana desde 05/01/2027". */
export function blockPeriodText({ from, to, weekly }: BlockPeriod) {
  if (weekly) return `Toda semana desde ${formatDateBr(from)}`
  return from === to ? formatDateBr(from) : `De ${formatDateBr(from)} a ${formatDateBr(to)}`
}

const periodFields = {
  reason: z.enum(BLOCK_REASONS, { error: BLOCK_MESSAGES.reason }),
  from: scheduleDate(APPOINTMENT_MESSAGES.date),
  to: scheduleDate(APPOINTMENT_MESSAGES.date),
  startTime: scheduleTime.nullable(),
  endTime: scheduleTime.nullable(),
  weekly: z.boolean({ error: APPOINTMENT_MESSAGES.frequency }),
}

function checkPeriod(block: BlockPeriod, context: z.RefinementCtx) {
  const refuse = (field: 'to' | 'startTime' | 'endTime', message: string) => context.addIssue({ code: 'custom', path: [field], message })
  if (block.startTime === null && block.endTime !== null) refuse('startTime', BLOCK_MESSAGES.time)
  else if (block.startTime !== null && (block.endTime === null || block.endTime <= block.startTime)) refuse('endTime', BLOCK_MESSAGES.end)
  // A date that is not real has its own message
  if (!isRealDate(block.from) || !isRealDate(block.to)) return
  const days = daysBetween(block.from, block.to) + 1
  if (days < 1) refuse('to', BLOCK_MESSAGES.toBeforeFrom)
  else if (block.weekly && days > 7) refuse('to', BLOCK_MESSAGES.weeklyTooLong)
  else if (!block.weekly && block.to < todayInSaoPaulo()) refuse('to', BLOCK_MESSAGES.over)
  else if (days > MAX_BLOCK_DAYS) refuse('to', BLOCK_MESSAGES.tooLong)
}

export const SESSIONS_ACTIONS = ['keep', 'cancel'] as const
export type SessionsAction = (typeof SESSIONS_ACTIONS)[number]

export const blockPreviewSchema = z.object(periodFields).superRefine(checkPeriod)

export const blockSchema = z
  .object({
    ...periodFields,
    /** What to do with the sessions she saw in the period; null when she saw none. */
    sessions: z
      .object({ action: z.enum(SESSIONS_ACTIONS), ids: z.array(z.string()).min(1).max(5000) }, { error: BLOCK_MESSAGES.sessions })
      .nullable(),
  })
  .superRefine(checkPeriod)

export const blockListQuerySchema = z
  .object({ from: scheduleDate(APPOINTMENT_MESSAGES.date), to: scheduleDate(APPOINTMENT_MESSAGES.date) })
  .refine((query) => !isRealDate(query.from) || !isRealDate(query.to) || (query.from <= query.to && daysBetween(query.from, query.to) < MAX_LIST_DAYS), {
    path: ['to'],
    error: APPOINTMENT_MESSAGES.period,
  })

export type BlockPreviewData = z.output<typeof blockPreviewSchema>
export type BlockInput = z.input<typeof blockSchema>
export type BlockData = z.output<typeof blockSchema>
export type BlockListQuery = z.output<typeof blockListQuerySchema>

export interface ScheduleBlock extends BlockPeriod {
  id: string
  reason: BlockReason
}

export interface ScheduleBlockList {
  blocks: ScheduleBlock[]
}

/** A session still to come inside a block. */
export interface BlockedSession {
  id: string
  patientName: string
  start: string
  /** Cancelling it does not cancel the receipt (SPEC-029, AC-23). */
  receiptIssued: boolean
}

export interface BlockPreview {
  sessions: BlockedSession[]
}

export interface BlockCreated {
  block: ScheduleBlock
  /** How many sessions were cancelled or kept. */
  sessions: number
}
