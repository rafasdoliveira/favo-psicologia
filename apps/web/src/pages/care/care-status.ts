import { currentClosing, formatDateBr } from '@favo/shared'
import type { Care } from '@favo/shared'

export const carePath = (patientId: string) => `/patients/${patientId}/care`

/** Closed, or of a patient made inactive before there was a closing: it takes resuming to write again. */
export function isClosed(care: Care) {
  return !care.active || currentClosing(care.closings) !== undefined
}

/** "Em acompanhamento", "Encerrado em 30/12/2026" or, without a closing, "Inativo" (SPEC-025, AC-21). */
export function careStatus(care: Care) {
  const closing = currentClosing(care.closings)
  if (closing) return `Encerrado em ${formatDateBr(closing.date)}`
  return care.active ? 'Em acompanhamento' : 'Inativo'
}
