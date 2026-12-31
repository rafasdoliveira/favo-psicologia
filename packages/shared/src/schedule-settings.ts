import { z } from 'zod'
import { formatDateBr, scheduleTime } from './appointments.js'

/** Texts of SPEC-030 and SPEC-031 ("Horários e lembretes"), as the psychologist reads them. */
export const SCHEDULE_SETTINGS_MESSAGES = {
  end: 'Informe um fim depois do início.',
  weekday: 'Informe um dia da semana válido.',
  daysBefore: 'Escolha quando enviar.',
  saved: 'Horários e lembretes salvos.',
  leave: 'O que você alterou nos horários e lembretes ainda não foi salvo.',
  outside: 'Fora do seu horário de atendimento.',
  outsideSeries: (count: number) =>
    count === 1 ? '1 atendimento fica fora do seu horário de atendimento.' : `${count} atendimentos ficam fora do seu horário de atendimento.`,
  remindersUnavailable: 'Os lembretes por e-mail ainda não estão disponíveis. Quando estiverem, você os liga aqui.',
} as const

/** By the number of the day, from Monday (1) to Sunday (7). */
export const WEEKDAYS = [
  { weekday: 1, label: 'Segunda' },
  { weekday: 2, label: 'Terça' },
  { weekday: 3, label: 'Quarta' },
  { weekday: 4, label: 'Quinta' },
  { weekday: 5, label: 'Sexta' },
  { weekday: 6, label: 'Sábado' },
  { weekday: 7, label: 'Domingo' },
] as const

export function weekdayOf(date: string) {
  return ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
}

const workingDay = z
  .object({
    weekday: z.int({ error: SCHEDULE_SETTINGS_MESSAGES.weekday }).min(1, { error: SCHEDULE_SETTINGS_MESSAGES.weekday }).max(7, { error: SCHEDULE_SETTINGS_MESSAGES.weekday }),
    start: scheduleTime,
    end: scheduleTime,
  })
  .refine((day) => day.start < day.end, { path: ['end'], error: SCHEDULE_SETTINGS_MESSAGES.end, when: () => true })

export type WorkingDay = z.output<typeof workingDay>

export const REMINDER_DAYS = [1, 2] as const
export type ReminderDays = (typeof REMINDER_DAYS)[number]

export const scheduleSettingsSchema = z.object({
  /** Only the days she works; none means that she did not set them. */
  workingHours: z
    .array(workingDay, { error: SCHEDULE_SETTINGS_MESSAGES.weekday })
    .refine((days) => new Set(days.map((day) => day.weekday)).size === days.length, { error: SCHEDULE_SETTINGS_MESSAGES.weekday }),
  reminders: z.object({
    enabled: z.boolean(),
    daysBefore: z.literal(REMINDER_DAYS, { error: SCHEDULE_SETTINGS_MESSAGES.daysBefore }),
    /** With the button to say if they are coming, or only the reminder. */
    asksAnswer: z.boolean(),
  }),
})

export type ScheduleSettingsData = z.output<typeof scheduleSettingsSchema>

export interface ScheduleSettings extends ScheduleSettingsData {
  /** Who the reminder says the session is with. */
  professionalName: string
  /** False while the reminders are off in this environment: nothing is sent, whatever is chosen (ADR-030). */
  remindersAvailable: boolean
}

export const DEFAULT_SCHEDULE_SETTINGS: ScheduleSettingsData = {
  workingHours: [],
  reminders: { enabled: false, daysBefore: 1, asksAnswer: true },
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** If a part of the session is outside of the hours of its day (SPEC-030, AC-3); never when no day was set (AC-5). */
export function isOutsideWorkingHours(hours: WorkingDay[], date: string, time: string, durationMinutes: number) {
  if (hours.length === 0) return false
  const day = hours.find(({ weekday }) => weekday === weekdayOf(date))
  if (!day) return true
  const start = minutesOf(time)
  return start < minutesOf(day.start) || start + durationMinutes > minutesOf(day.end)
}

/** What the reminder says, with the day as it is written in it (SPEC-031, AC-1). */
export function reminderSentence(professionalName: string, date: string, time: string) {
  return `Você tem um horário com ${professionalName} em ${formatDateBr(date).slice(0, 5)}, às ${time}.`
}
