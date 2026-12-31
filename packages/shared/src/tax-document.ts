export function isValidCpf(digits: string) {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false
  const check = (length: number) => {
    const sum = digits.slice(0, length).split('').reduce((total, digit, i) => total + Number(digit) * (length + 1 - i), 0)
    return ((sum * 10) % 11) % 10
  }
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10])
}

export function formatCpf(digits: string) {
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
}

/** The first positions of a CNPJ issued since July 2026 may have letters; its two check digits never do. */
const CNPJ_PATTERN = /^[0-9A-Z]{12}\d{2}$/

export function isValidCnpj(cnpj: string) {
  if (!CNPJ_PATTERN.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false
  const check = (length: number) => {
    // Weights from 2 to 9, from the right; Receita Federal gives each character its ASCII code minus 48, so a digit is worth itself
    const sum = Array.from(cnpj.slice(0, length)).reduce((total, character, i) => total + (character.charCodeAt(0) - 48) * (((length - 1 - i) % 8) + 2), 0)
    return sum % 11 < 2 ? 0 : 11 - (sum % 11)
  }
  return check(12) === Number(cnpj[12]) && check(13) === Number(cnpj[13])
}

/** A CPF or a CNPJ as it is stored: without symbols, and with capital letters. */
export function taxDocumentKey(document: string) {
  return document.replace(/[\s./-]/g, '').toUpperCase()
}

export function isValidTaxDocument(key: string) {
  return isValidCpf(key) || isValidCnpj(key)
}

export function formatTaxDocument(key: string) {
  if (key.length !== 14) return formatCpf(key)
  return `${key.slice(0, 2)}.${key.slice(2, 5)}.${key.slice(5, 8)}/${key.slice(8, 12)}-${key.slice(12)}`
}
