import { z } from 'zod'

// Amounts in reais: text with two decimals and a dot ("1234.50"), never a float (SPEC-007)

export const FEE_MESSAGE = 'Informe um valor de R$ 0,00 a R$ 99.999,99.'

/**
 * What was typed, in the form of the API: "1.234,5" becomes "1234.5" and an empty field, null. A text that is not
 * an amount comes back as it is, for the schema to refuse.
 */
export function parseFee(typed: string): string | null {
  const text = typed.trim()
  if (!text) return null
  // With the dot only where it separates thousands: "1.234" is one thousand, as Brazilians write it
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(text)) return text.replaceAll('.', '').replace(',', '.')
  return /^\d+,\d+$/.test(text) ? text.replace(',', '.') : text
}

/** "1234.50" as "R$ 1.234,50". */
export function formatAmount(amount: string) {
  const [whole, cents] = amount.split('.')
  return `R$ ${BigInt(whole).toLocaleString('pt-BR')},${cents}`
}

/** "1234.50" as "1.234,50", to edit. */
export function typedFee(fee: string | null) {
  return fee === null ? '' : formatAmount(fee).slice('R$ '.length)
}

/** An appointment without a fee, or with the fee zero, has nothing to pay (AC-12, AC-13). */
export function isCharged(fee: string | null): fee is string {
  return fee !== null && Number(fee) > 0
}

/** From 0 to 99,999.99, with at most two decimals; always comes out with two. */
export const amountOf = (error: string) =>
  z
    .string({ error })
    .regex(/^\d{1,5}(\.\d{1,2})?$/, { error })
    .transform((value) => {
      const [whole, cents = ''] = value.split('.')
      return `${Number(whole)}.${cents.padEnd(2, '0')}`
    })

export const amount = amountOf(FEE_MESSAGE)

/** The fee of a new appointment, which may come without one (AC-3). */
export const newFee = amount.nullish().transform((value) => value ?? null)
