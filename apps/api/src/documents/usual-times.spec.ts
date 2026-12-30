import { usualTimes } from './usual-times'

/** Fifty minutes from this time of Brasília. */
function session(date: string, time = '09:00') {
  const startsAt = new Date(`${date}T${time}:00-03:00`)
  return { startsAt, endsAt: new Date(startsAt.getTime() + 50 * 60_000) }
}

// December 2026: the 7th, 14th, 21st and 28th are Mondays
describe('usualTimes', () => {
  it.each([
    ['one day of the week', [session('2026-12-07'), session('2026-12-14'), session('2026-12-21')], 'às segundas-feiras, das 09:00 às 09:50'],
    [
      'two days of the week, whatever their order',
      [session('2026-12-10', '14:00'), session('2026-12-07'), session('2026-12-17', '14:00'), session('2026-12-14')],
      'às segundas-feiras, das 09:00 às 09:50 e às quintas-feiras, das 14:00 às 14:50',
    ],
    ['one session out of the habit', [session('2026-12-05'), session('2026-12-12'), session('2026-12-15')], 'aos sábados, das 09:00 às 09:50'],
    ['the day of Brasília, not of UTC', [session('2026-12-07', '22:00'), session('2026-12-14', '22:00')], 'às segundas-feiras, das 22:00 às 22:50'],
    ['a single session', [session('2026-12-07')], ''],
    ['no session', [], ''],
    ['mostly different times', [session('2026-12-07'), session('2026-12-14'), session('2026-12-15'), session('2026-12-16'), session('2026-12-17')], ''],
  ])('SPEC-026 · AC-2 · %s', (_, sessions, expected) => {
    // Act
    const result = usualTimes(sessions)

    // Assert
    expect(result).toBe(expected)
  })
})
