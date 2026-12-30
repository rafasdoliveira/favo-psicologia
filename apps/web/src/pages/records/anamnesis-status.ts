import { ANAMNESIS_STATUS_LABELS, formatDateBr, saoPauloParts } from '@favo/shared'
import type { Anamnesis } from '@favo/shared'

/** "Finalizada em 09/03/2026.", "Versão 2, corrigida em 10/03/2026.", "Incompleta." or "Não iniciada." */
export function anamnesisStatusText({ status, finishedAt, correctedAt, version }: Anamnesis) {
  if (!finishedAt) return `${ANAMNESIS_STATUS_LABELS[status]}.`
  const day = formatDateBr(saoPauloParts(correctedAt ?? finishedAt).date)
  return correctedAt ? `Versão ${version}, corrigida em ${day}.` : `Finalizada em ${day}.`
}
