import { digitsOf } from '@favo/shared'

export type Mask = 'phone' | 'cpf'

export const MASK_DIGITS: Record<Mask, number> = { phone: 11, cpf: 11 }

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

/** Only the country code: 55 is also an area code, so it takes a plus sign or a whole mobile number after it. */
function withoutCountryCode(text: string) {
  const digits = digitsOf(text)
  return digits.startsWith('55') && (text.trim().startsWith('+') || digits.length === 13) ? digits.slice(2) : digits
}

/** What was typed so far, with its symbols. Digits in excess are kept, for the validation to refuse the number. */
export function applyMask(mask: Mask, text: string) {
  return mask === 'cpf' ? maskCpf(digitsOf(text)) : maskPhone(withoutCountryCode(text))
}
