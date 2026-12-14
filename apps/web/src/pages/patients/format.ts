import { formatPhone } from '@favo/shared'

export function years(age: number) {
  return age === 1 ? '1 ano' : `${age} anos`
}

/** YYYY-MM-DD as the screens show dates (DD/MM/YYYY). */
export function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

export function phoneOrDash(phone: string | null) {
  return phone ? formatPhone(phone) : '—'
}
