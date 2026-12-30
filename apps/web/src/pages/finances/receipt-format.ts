import { monthPeriod } from '@favo/shared'
import type { ReceiptPayer, ReceiptPeriod } from '@favo/shared'

/** "Carla Nunes, mãe": the relationship is registered with a capital letter. */
export function payerText({ name, relationship }: ReceiptPayer) {
  return `${name}, ${relationship.charAt(0).toLowerCase()}${relationship.slice(1)}`
}

/** The address of the tab "Recibos" in this period. */
export function receiptsPath({ from, to }: ReceiptPeriod) {
  const month = from.slice(0, 7)
  const whole = monthPeriod(month)
  return `/finances?tab=receipts&${whole.from === from && whole.to === to ? `month=${month}` : `from=${from}&to=${to}`}`
}
