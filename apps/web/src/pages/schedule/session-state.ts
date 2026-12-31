import { REMINDER_ANSWER_LABELS, saoPauloParts } from '@favo/shared'
import type { AppointmentSummary } from '@favo/shared'
import { typeLabel } from './format'

export type SessionState = 'note-missing' | 'done' | 'missed' | 'next' | 'scheduled' | 'cancelled'

/** Beside the name, in the day. */
const STATE_LABELS: Record<SessionState, string> = {
  'note-missing': 'Falta a evolução',
  done: 'Concluído',
  missed: 'Faltou',
  next: 'Próximo',
  scheduled: 'Agendado',
  cancelled: 'Cancelado',
}

/** After the time, in the week, where the color says the rest. */
const WEEK_LABELS: Partial<Record<SessionState, string>> = { 'note-missing': 'sem evolução', missed: 'faltou', cancelled: 'cancelado' }

const startsAfter = (appointment: AppointmentSummary, now: Date) => new Date(appointment.start) > now

/** The first session of today still to come, among the ones shown. */
export function nextOf(appointments: AppointmentSummary[], now: Date) {
  const today = saoPauloParts(now).date
  return appointments.find((appointment) => appointment.status === 'scheduled' && startsAfter(appointment, now) && saoPauloParts(appointment.start).date === today)?.id
}

export function stateOf(appointment: AppointmentSummary, now: Date, nextId: string | undefined): SessionState {
  if (appointment.status === 'cancelled') return 'cancelled'
  if (appointment.missed) return 'missed'
  if (startsAfter(appointment, now)) return appointment.id === nextId ? 'next' : 'scheduled'
  return appointment.needsNote ? 'note-missing' : 'done'
}

/** What the patient answered to the reminder matters while the session is to come (SPEC-031, AC-16). */
function answerOf({ reminderAnswer }: AppointmentSummary, state: SessionState) {
  return reminderAnswer && (state === 'next' || state === 'scheduled') ? REMINDER_ANSWER_LABELS[reminderAnswer] : null
}

const joined = (...texts: (string | null | undefined)[]) => texts.filter(Boolean).join(', ')

/** "08:00, sem evolução". */
export function weekText(appointment: AppointmentSummary, state: SessionState) {
  return joined(saoPauloParts(appointment.start).time, WEEK_LABELS[state], answerOf(appointment, state))
}

/** "Agendado", or what the patient answered. */
export function dayText(appointment: AppointmentSummary, state: SessionState) {
  return joined(STATE_LABELS[state], answerOf(appointment, state))
}

/** "09:00 às 09:50, Marina Duarte, Atendimento, Concluído" (AC-11). */
export function sessionName(appointment: AppointmentSummary, state: SessionState) {
  const { time } = saoPauloParts(appointment.start)
  return joined(`${time} às ${saoPauloParts(appointment.end).time}`, appointment.patientName, typeLabel(appointment), dayText(appointment, state))
}
