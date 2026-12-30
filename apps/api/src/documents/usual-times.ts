import { saoPauloParts } from '@favo/shared'

const WEEKDAYS = ['aos domingos', 'às segundas-feiras', 'às terças-feiras', 'às quartas-feiras', 'às quintas-feiras', 'às sextas-feiras', 'aos sábados']

/** From how many sessions on the same day and time it is a habit, and how many of those a week can have. */
const HABIT = 2
const MAX_A_WEEK = 3

/**
 * "às segundas-feiras, das 09:00 às 09:50" from the last sessions, or empty when they follow no pattern: a declaration
 * (SPEC-026, AC-2) says only what most of them have in common.
 */
export function usualTimes(sessions: { startsAt: Date; endsAt: Date }[]) {
  const counts = new Map<string, number>()
  for (const { startsAt, endsAt } of sessions) {
    const { date, time } = saoPauloParts(startsAt)
    const key = `${new Date(`${date}T00:00:00Z`).getUTCDay()} ${time} ${saoPauloParts(endsAt).time}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const habits = [...counts].filter(([, count]) => count >= HABIT)
  const covered = habits.reduce((total, [, count]) => total + count, 0)
  if (habits.length === 0 || habits.length > MAX_A_WEEK || covered * 2 < sessions.length) return ''
  return habits
    .map(([key]) => key)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => {
      const [weekday, start, end] = key.split(' ')
      return `${WEEKDAYS[Number(weekday)]}, das ${start} às ${end}`
    })
    .join(' e ')
}
