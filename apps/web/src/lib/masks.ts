import { digitsOf } from '@favo/shared'

export type Mask = 'phone' | 'cpf' | 'date' | 'zipCode'

export const MASK_DIGITS: Record<Mask, number> = { phone: 11, cpf: 11, date: 8, zipCode: 8 }

function maskPhone(digits: string) {
  if (digits.length === 0) return ''
  if (digits.length <= 2) return `(${digits}`
  const local = digits.slice(2)
  // Eight digits are a landline; the ninth moves the hyphen
  const prefix = local.length > 8 ? 5 : 4
  const end = local.slice(prefix)
  return `(${digits.slice(0, 2)}) ${local.slice(0, prefix)}${end && `-${end}`}`
}

function maskCpf(digits: string) {
  const groups = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 9)].filter(Boolean).join('.')
  return digits.length > 9 ? `${groups}-${digits.slice(9)}` : groups
}

function maskZipCode(digits: string) {
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
}

/** Only the country code: 55 is also an area code, so it takes a plus sign or a whole mobile number after it. */
function withoutCountryCode(text: string) {
  const digits = digitsOf(text)
  return digits.startsWith('55') && (text.trim().startsWith('+') || digits.length === 13) ? digits.slice(2) : digits
}

function maskDate(text: string) {
  // A date copied from a system comes as YYYY-MM-DD
  const iso = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(text)
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`
  const typed = text.replace(/[^\d/]/g, '')
  // The slash typed after one digit ends the day or the month: "1/" is the 1st, not the start of the 10th
  if (/^(\d{2}\/)?\d\/$/.test(typed)) return typed.replace(/\d\/$/, (part) => `0${part}`)
  // With the slashes in place, a digit taken out of the middle does not pull the next ones
  if (/\d/.test(typed) && /^\d{0,2}\/\d{0,2}(\/\d{0,4})?$/.test(typed)) return typed
  const digits = digitsOf(typed)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
}

/** What was typed so far, with its symbols. Digits in excess are kept, for the validation to refuse the number. */
export function applyMask(mask: Mask, text: string) {
  if (mask === 'date') return maskDate(text)
  if (mask === 'zipCode') return maskZipCode(digitsOf(text))
  return mask === 'cpf' ? maskCpf(digitsOf(text)) : maskPhone(withoutCountryCode(text))
}
