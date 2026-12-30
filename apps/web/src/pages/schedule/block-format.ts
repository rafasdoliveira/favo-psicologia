import { blockPeriodText } from '@favo/shared'
import type { BlockedSession, ScheduleBlock } from '@favo/shared'
import { shortDay } from './format'

/** "Beatriz Sampaio e Theo Albuquerque têm horário em 31/12." */
export function whoIsInside(sessions: BlockedSession[]) {
  const names = [...new Set(sessions.map(({ patientName }) => patientName))]
  const days = [...new Set(sessions.map(({ start }) => shortDay(start)))]
  // One name more would take no more room than saying that there is one
  const shown = names.length > 3 ? [...names.slice(0, 2), `mais ${names.length - 2} pacientes`] : names
  const who = shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')} e ${shown[shown.length - 1]}`
  return `${who} ${names.length === 1 ? 'tem' : 'têm'} horário ${days.length === 1 ? `em ${days[0]}` : 'no período'}.`
}

/** What a blocked day says of the block: its hours or, for whole days, its period. */
export function blockTimeText(block: ScheduleBlock) {
  return block.startTime && block.endTime ? `${block.startTime}–${block.endTime}` : blockPeriodText(block)
}
