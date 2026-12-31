import { z } from 'zod'

/** Texts of SPEC-031 that who receives a reminder reads, and the ones of its answers for the psychologist. */
export const REMINDER_MESSAGES = {
  invalidLink: 'Este link não vale mais. Fale com quem atende você.',
  answer: 'Escolha uma resposta.',
  /** To the psychologist, once. */
  declined: ({ patientName, byGuardian, day }: { patientName: string; byGuardian: boolean; day: string }) =>
    byGuardian ? `O responsável avisou que ${patientName} não vai em ${day}.` : `${patientName} avisou que não vai em ${day}.`,
} as const

export const REMINDER_ANSWERS = ['confirmed', 'declined'] as const
export type ReminderAnswer = (typeof REMINDER_ANSWERS)[number]

/** Beside the time of a session in the schedule. */
export const REMINDER_ANSWER_LABELS: Record<ReminderAnswer, string> = { confirmed: 'confirmou', declined: 'não vai' }

const token = z.string({ error: REMINDER_MESSAGES.invalidLink }).min(1, { error: REMINDER_MESSAGES.invalidLink }).max(200, { error: REMINDER_MESSAGES.invalidLink })

export const reminderLinkSchema = z.object({ token })
export const reminderAnswerSchema = z.object({ token, answer: z.enum(REMINDER_ANSWERS, { error: REMINDER_MESSAGES.answer }) })
export const declinedSeenSchema = z.object({ ids: z.array(z.string()).max(1000) })

export type ReminderLinkData = z.output<typeof reminderLinkSchema>
export type ReminderAnswerData = z.output<typeof reminderAnswerSchema>
export type DeclinedSeenData = z.output<typeof declinedSeenSchema>

/** What the public page shows: nothing of the patient. */
export interface ReminderLink {
  start: string
  durationMinutes: number
  professionalName: string
  answer: ReminderAnswer | null
}

/** Who said they are not coming, not seen yet. */
export interface DeclinedReminder {
  id: string
  appointmentId: string
  patientName: string
  /** The guardian of a minor answered. */
  byGuardian: boolean
  start: string
}

export interface DeclinedReminderList {
  reminders: DeclinedReminder[]
}
