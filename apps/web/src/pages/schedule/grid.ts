import { addDays, saoPauloParts } from '@favo/shared'
import type { AppointmentSummary } from '@favo/shared'

/** The hours the grid always has; a session out of them stretches it (SPEC-023, AC-3). */
const FIRST_HOUR = 8
const LAST_HOUR = 18
const DAY_MINUTES = 24 * 60
/** From this many hours up, the time between two sessions is offered (AC-7). */
const FREE_HOURS = 2

/** Something with a time in a day, in minutes from its midnight in Brasília. */
export interface Span {
  id: string
  start: number
  end: number
}

/** "14:50" in minutes from midnight. */
export function minutesOf(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** "14:00" for 840; "24:00" for the end of the day. */
export function timeOf(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Drawn on the day it starts, at most until its end. */
export function spanOf({ id, start, durationMinutes }: Pick<AppointmentSummary, 'id' | 'start' | 'durationMinutes'>): Span {
  const from = minutesOf(saoPauloParts(start).time)
  return { id, start: from, end: Math.min(from + durationMinutes, DAY_MINUTES) }
}

/** The first and the last hour of a grid with these spans, at least until `lastHour`. */
export function hoursOf(spans: Span[], lastHour = LAST_HOUR) {
  return {
    first: Math.min(FIRST_HOUR, ...spans.map(({ start }) => Math.floor(start / 60))),
    last: Math.max(lastHour, ...spans.map(({ end }) => Math.ceil(end / 60))),
  }
}

export interface Lane {
  /** Its place from the left, of `lanes` side by side. */
  lane: number
  lanes: number
}

/** Side by side the ones that would cover each other, each one at least `lowest` minutes tall (AC-4). */
export function lanesOf(spans: Span[], lowest: number): Map<string, Lane> {
  const lanes = new Map<string, Lane>()
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end)
  let group: { id: string; lane: number }[] = []
  // Until when each lane of the group is taken
  let taken: number[] = []
  const close = () => {
    for (const { id, lane } of group) lanes.set(id, { lane, lanes: taken.length })
    group = []
    taken = []
  }
  for (const { id, start, end } of sorted) {
    if (group.length > 0 && taken.every((until) => until <= start)) close()
    const free = taken.findIndex((until) => until <= start)
    const lane = free === -1 ? taken.length : free
    taken[lane] = Math.max(end, start + lowest)
    group.push({ id, lane })
  }
  close()
  return lanes
}

/** The whole hours between two spans, from `now` on; only what is long enough to be offered (AC-7). */
export function freeTimes(spans: Span[], now: number) {
  const free: { start: number; end: number }[] = []
  const sorted = [...spans].sort((a, b) => a.start - b.start)
  let until: number | null = null
  for (const { start, end } of sorted) {
    if (until !== null) {
      const from = Math.ceil(Math.max(until, now) / 60) * 60
      const to = Math.floor(start / 60) * 60
      if (to - from >= FREE_HOURS * 60) free.push({ start: from, end: to })
    }
    until = Math.max(until ?? 0, end)
  }
  return free
}

const part = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' })
  return (date: string) => format.format(new Date(`${date}T00:00:00Z`))
}
const month = part({ month: 'long' })
const weekday = part({ weekday: 'long' })
const shortWeekday = part({ weekday: 'short' })

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const dayOf = (date: string) => String(Number(date.slice(8)))
const yearOf = (date: string) => date.slice(0, 4)

/** "28 de dezembro a 3 de janeiro" or "7 a 13 de dezembro", with the year when the first day is not of this one (AC-1). */
export function weekTitle(monday: string, today: string) {
  const sunday = addDays(monday, 6)
  const year = (date: string) => (yearOf(monday) === yearOf(today) ? '' : ` de ${yearOf(date)}`)
  const last = `${dayOf(sunday)} de ${month(sunday)}${year(sunday)}`
  if (monday.slice(0, 7) === sunday.slice(0, 7)) return `${dayOf(monday)} a ${last}`
  return `${dayOf(monday)} de ${month(monday)}${year(monday)} a ${last}`
}

/** "Quarta, 30 de dezembro", with the year when it is not this one. */
export function dayTitle(date: string, today: string) {
  const year = yearOf(date) === yearOf(today) ? '' : ` de ${yearOf(date)}`
  return `${capitalized(weekday(date).replace('-feira', ''))}, ${dayOf(date)} de ${month(date)}${year}`
}

/** "Dezembro", with the year when it is not the one of today, or always without a today. */
export function monthTitle(date: string, today: string | null) {
  return `${capitalized(month(date))}${today && yearOf(date) === yearOf(today) ? '' : ` de ${yearOf(date)}`}`
}

/** "seg". */
export function weekdayShort(date: string) {
  return shortWeekday(date).replace('.', '')
}

/** "Seg 28", or "Hoje, 30" for today. */
export function columnTitle(date: string, today: string) {
  return date === today ? `Hoje, ${dayOf(date)}` : `${capitalized(weekdayShort(date))} ${dayOf(date)}`
}
