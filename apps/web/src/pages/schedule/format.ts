import {
  APPOINTMENT_TYPE_LABELS,
  formatAmount,
  formatDateBr,
  isCharged,
  PAYMENT_MESSAGES,
  PAYMENT_STATUS_LABELS,
  REMINDER_ANSWER_LABELS,
  saoPauloParts,
} from '@favo/shared'
import type { AppointmentSummary, ReminderAnswer } from '@favo/shared'

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' })

/** "quarta-feira, 16/12" for a YYYY-MM-DD date. */
export function dayLabel(date: string) {
  return `${weekday.format(new Date(`${date}T00:00:00Z`))}, ${formatDateBr(date).slice(0, 5)}`
}

export function timeRange(appointment: Pick<AppointmentSummary, 'start' | 'end'>) {
  return `${saoPauloParts(appointment.start).time}–${saoPauloParts(appointment.end).time}`
}

/** "16/12/2026 14:00–14:50", in Brasília time. */
export function dateAndTimeRange(appointment: Pick<AppointmentSummary, 'start' | 'end'>) {
  return `${formatDateBr(saoPauloParts(appointment.start).date)} ${timeRange(appointment)}`
}

/** "16/12/2026, 14:00", in Brasília time. */
export function dateAndTime(instant: string) {
  const { date, time } = saoPauloParts(instant)
  return `${formatDateBr(date)}, ${time}`
}

/** "16/12", in Brasília time. */
export function shortDay(instant: string) {
  return formatDateBr(saoPauloParts(instant).date).slice(0, 5)
}

/** "16/12/2026 às 14:00", in Brasília time: when something was saved. */
export function dateAtTime(instant: string) {
  const { date, time } = saoPauloParts(instant)
  return `${formatDateBr(date)} às ${time}`
}

/** If the session happened, or is happening: not cancelled and already started (SPEC-011). */
export function hasStarted(appointment: Pick<AppointmentSummary, 'start' | 'status'>) {
  return appointment.status === 'scheduled' && new Date(appointment.start) <= new Date()
}

export function typeLabel(appointment: Pick<AppointmentSummary, 'type'>) {
  return APPOINTMENT_TYPE_LABELS[appointment.type]
}

/** "Pago", "Pendente" or "Cancelado" in the schedule; nothing when there is no fee to pay (SPEC-007, AC-15). */
export function scheduleLabel(appointment: Pick<AppointmentSummary, 'fee' | 'paymentStatus'>) {
  if (appointment.paymentStatus !== 'cancelled' && !isCharged(appointment.fee)) return null
  return PAYMENT_STATUS_LABELS[appointment.paymentStatus]
}

/** "Confirmou" or "Não vai", where it stands by itself. */
export function answerText(answer: ReminderAnswer) {
  const label = REMINDER_ANSWER_LABELS[answer]
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function feeText(fee: string | null) {
  if (fee === null) return PAYMENT_MESSAGES.noFee
  return isCharged(fee) ? formatAmount(fee) : PAYMENT_MESSAGES.noCharge
}
