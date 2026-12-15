import { APPOINTMENT_TYPE_LABELS, formatDateBr, saoPauloParts } from '@favo/shared'
import type { AppointmentSummary } from '@favo/shared'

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

export function typeLabel(appointment: Pick<AppointmentSummary, 'type'>) {
  return APPOINTMENT_TYPE_LABELS[appointment.type]
}
