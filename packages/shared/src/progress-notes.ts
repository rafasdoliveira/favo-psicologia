import { z } from 'zod'
import { APPOINTMENT_MESSAGES, formatDateBr, isRealDate, saoPauloInstant, scheduleDate, scheduleTime } from './appointments.js'
import type { AppointmentType } from './appointments.js'
import { pageFields } from './patients.js'
import { storableText } from './text.js'

/** Texts of SPEC-011 (write and read progress notes) and SPEC-012 (correct them), as the psychologist reads them. */
export const PROGRESS_NOTE_MESSAGES = {
  date: APPOINTMENT_MESSAGES.date,
  time: APPOINTMENT_MESSAGES.time,
  future: 'A sessão ainda não aconteceu.',
  text: 'Escreva a evolução.',
  textLimit: 'Use até 20.000 caracteres.',
  appointment: 'Escolha um atendimento deste paciente que já começou.',
  id: 'Recarregue a página e tente de novo.',
  saved: 'Evolução salva.',
  none: 'Nenhuma evolução ainda.',
  anamnesisFirst: 'Preencha a anamnese antes de escrever a evolução.',
  appointmentTaken: 'Este atendimento já tem uma evolução.',
  alreadySaved: 'Esta evolução já foi salva. Copie o que digitou e recarregue a página.',
  notYours: 'Somente quem acompanha o paciente pode ver as evoluções.',
  leave: 'O texto digitado será perdido.',
  corrected: 'Correção salva. O texto anterior continua no histórico.',
  unchanged: 'Nada foi alterado.',
  outdated: 'Esta evolução foi alterada em outra aba ou aparelho. Copie o que digitou e recarregue a página.',
  notFound: 'Evolução não encontrada.',
} as const

export const MAX_NOTE_LENGTH = 20_000

/** "3 evoluções · última em 16/12/2026" */
export function progressNotesCount(count: number, lastDate: string) {
  return `${count} ${count === 1 ? 'evolução' : 'evoluções'} · última em ${formatDateBr(lastDate)}`
}

const noteText = z
  .string({ error: PROGRESS_NOTE_MESSAGES.text })
  .transform(storableText)
  .refine((text) => text.trim() !== '', { error: PROGRESS_NOTE_MESSAGES.text })
  .refine((text) => text.length <= MAX_NOTE_LENGTH, { error: PROGRESS_NOTE_MESSAGES.textLimit })

/** What she writes of a session, in a new note and in a correction. */
const noteFields = {
  date: scheduleDate(PROGRESS_NOTE_MESSAGES.date),
  time: scheduleTime,
  text: noteText,
  appointmentId: z
    .union([z.literal(''), z.guid({ error: PROGRESS_NOTE_MESSAGES.appointment }).toLowerCase()], { error: PROGRESS_NOTE_MESSAGES.appointment })
    .nullish()
    .transform((id) => id || null),
}

function refuseFuture({ date, time }: { date: string; time: string }, context: z.RefinementCtx) {
  // Without a real date and time there is no instant to compare: their own messages already answer
  if (!isRealDate(date) || !scheduleTime.safeParse(time).success) return
  if (saoPauloInstant(date, time) > new Date()) {
    context.addIssue({ code: 'custom', path: ['date'], message: PROGRESS_NOTE_MESSAGES.future })
  }
}

export const progressNoteSchema = z
  .object({
    /** Made by the screen, so a save repeated after a network failure is the same note. */
    id: z.guid({ error: PROGRESS_NOTE_MESSAGES.id }).toLowerCase(),
    ...noteFields,
  })
  .superRefine(refuseFuture)

/** The whole note as corrected, over the version it was read in (SPEC-012). */
export const progressNoteCorrectionSchema = z
  .object({
    version: z.int({ error: PROGRESS_NOTE_MESSAGES.id }).min(1, { error: PROGRESS_NOTE_MESSAGES.id }),
    ...noteFields,
  })
  .superRefine(refuseFuture)

export const progressNoteListQuerySchema = z.object(pageFields)

export type ProgressNoteInput = z.input<typeof progressNoteSchema>
export type ProgressNoteData = z.output<typeof progressNoteSchema>
export type ProgressNoteCorrectionInput = z.input<typeof progressNoteCorrectionSchema>
export type ProgressNoteCorrectionData = z.output<typeof progressNoteCorrectionSchema>
export type ProgressNoteListQuery = z.output<typeof progressNoteListQuerySchema>

// ── Contract of the routes ─────────────────────────────────────────────────

export interface ProgressNote {
  id: string
  /** The date and time of the session, as written by her. */
  sessionAt: string
  text: string
  appointmentId: string | null
  /** The number of the current version, 1 as it was written (SPEC-012). */
  version: number
  /** When the current version was saved; null when never corrected. */
  correctedAt: string | null
}

export interface ProgressNoteVersion {
  number: number
  /** The date and time of the session, in Brasília. */
  date: string
  time: string
  text: string
  appointmentId: string | null
  savedAt: string
  /** Null for the current version. */
  replacedAt: string | null
}

/** The newest first. */
export interface ProgressNoteVersionList {
  versions: ProgressNoteVersion[]
}

/** The most recent session first. */
export interface ProgressNoteList {
  notes: ProgressNote[]
  total: number
  page: number
  size: number
}

/** A session that a note can be linked to. */
export interface LinkableAppointment {
  id: string
  start: string
  type: AppointmentType
}

export interface LinkableAppointments {
  appointments: LinkableAppointment[]
}
