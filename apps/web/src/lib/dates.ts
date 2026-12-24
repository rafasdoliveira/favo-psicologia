import { formatDateBr } from '@favo/shared'

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/

/** How a date is shown while it is typed: a whole one as `dd/mm/aaaa`, and what is still being typed as it is. */
export function toTyped(value: string) {
  return ISO.test(value) ? formatDateBr(value) : value
}

/**
 * What was typed as the forms keep it: a whole date as `YYYY-MM-DD`, real or not, and the rest as typed, for the validation to
 * refuse instead of taking as blank.
 */
export function fromTyped(text: string) {
  const whole = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  return whole ? `${whole[3]}-${whole[2]}-${whole[1]}` : text
}

/** "1/3/2026", from a paste or a correction, once she leaves the field. */
export function completeTyped(text: string) {
  return text.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, (_, day: string, month: string, year: string) =>
    [day.padStart(2, '0'), month.padStart(2, '0'), year].join('/'),
  )
}

/** The calendar works with the date of the browser's clock; only year, month and day go in and out, so no time zone changes the day. */
export function toCalendar(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  const result = new Date(2000, month - 1, day)
  // `new Date` takes the years 0 to 99 as 1900 to 1999
  result.setFullYear(year, month - 1, day)
  return result
}

export function fromCalendar(date: Date) {
  return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
