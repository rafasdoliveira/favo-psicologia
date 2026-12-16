import { z } from 'zod'
import { APPOINTMENT_MESSAGES, formatDateBr, isRealDate, saoPauloInstant, scheduleDate, scheduleTime } from './appointments.js'
import type { AppointmentType } from './appointments.js'
import { pageFields } from './patients.js'
import { storableText } from './text.js'

/** Texts of SPEC-011 (write and read progress notes), as the psychologist reads them. */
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

export const progressNoteSchema = z
  .object({
    /** Made by the screen, so a save repeated after a network failure is the same note. */
    id: z.guid({ error: PROGRESS_NOTE_MESSAGES.id }).toLowerCase(),
    date: scheduleDate(PROGRESS_NOTE_MESSAGES.date),
    time: scheduleTime,
    text: noteText,
    appointmentId: z
      .union([z.literal(''), z.guid({ error: PROGRESS_NOTE_MESSAGES.appointment }).toLowerCase()], { error: PROGRESS_NOTE_MESSAGES.appointment })
      .nullish()
      .transform((id) => id || null),
  })
  .superRefine(({ date, time }, context) => {
    // Without a real date and time there is no instant to compare: their own messages already answer
    if (!isRealDate(date) || !scheduleTime.safeParse(time).success) return
    if (saoPauloInstant(date, time) > new Date()) {
      context.addIssue({ code: 'custom', path: ['date'], message: PROGRESS_NOTE_MESSAGES.future })
    }
  })

export const progressNoteListQuerySchema = z.object(pageFields)

export type ProgressNoteInput = z.input<typeof progressNoteSchema>
export type ProgressNoteData = z.output<typeof progressNoteSchema>
export type ProgressNoteListQuery = z.output<typeof progressNoteListQuerySchema>

// ── Contract of the routes ─────────────────────────────────────────────────

export interface ProgressNote {
  id: string
  /** The date and time of the session, as written by her. */
  sessionAt: string
  text: string
  appointmentId: string | null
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
