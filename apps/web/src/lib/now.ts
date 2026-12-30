import { saoPauloParts } from '@favo/shared'

/** The day and the time in Brasília, when it is called. */
export function nowInSaoPaulo() {
  return saoPauloParts(new Date())
}
