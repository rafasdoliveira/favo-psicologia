import { describe, expect, it } from 'vitest'
import { columnTitle, dayTitle, freeTimes, hoursOf, lanesOf, minutesOf, monthTitle, spanOf, timeOf, weekTitle } from './grid'

const span = (id: string, from: string, to: string) => ({ id, start: minutesOf(from), end: minutesOf(to) })

// SPEC-023 · Where each session goes in the grid
const TODAY = '2026-12-30'

describe('grid of the schedule', () => {
  it('AC-2 · a session goes from its start, in Brasília, for as long as it lasts', () => {
    // Act
    const placed = spanOf({ id: 'a', start: '2026-12-30T17:00:00.000Z', durationMinutes: 50 })

    // Assert
    expect(placed).toEqual(span('a', '14:00', '14:50'))
  })

  it('AC-3 · one that goes past midnight is drawn until 24:00', () => {
    // Act
    const placed = spanOf({ id: 'a', start: '2026-12-31T02:30:00.000Z', durationMinutes: 50 })

    // Assert
    expect(placed).toEqual(span('a', '23:30', '24:00'))
  })

  it.each([
    ['without sessions', [], { first: 8, last: 18 }],
    ['with sessions inside', [span('a', '08:00', '08:50'), span('b', '17:10', '18:00')], { first: 8, last: 18 }],
    ['with one before and one after', [span('a', '06:30', '07:20'), span('b', '20:30', '21:20')], { first: 6, last: 22 }],
  ])('AC-3 · the hours of a grid %s', (_, spans, hours) => {
    // Act
    const shown = hoursOf(spans)

    // Assert
    expect(shown).toEqual(hours)
  })

  it.each([
    ['one after the other', [span('a', '09:00', '09:50'), span('b', '10:00', '10:50')], [[0, 1], [0, 1]]],
    ['at the same time', [span('a', '09:00', '09:50'), span('b', '09:00', '09:50')], [[0, 2], [1, 2]]],
    ['so short that the next one would be covered', [span('a', '09:00', '09:10'), span('b', '09:15', '10:00')], [[0, 2], [1, 2]]],
    ['with a third one in the lane that is free again', [span('a', '09:00', '11:00'), span('b', '09:30', '10:00'), span('c', '10:30', '11:30')], [[0, 2], [1, 2], [1, 2]]],
    ['with one more after the crowd', [span('a', '09:00', '10:00'), span('b', '09:30', '10:30'), span('c', '10:30', '11:00')], [[0, 2], [1, 2], [0, 1]]],
  ])('AC-4 · sessions %s', (_, spans, places) => {
    // Act
    const lanes = lanesOf(spans, 26)

    // Assert
    expect(spans.map(({ id }) => [lanes.get(id)?.lane, lanes.get(id)?.lanes])).toEqual(places)
  })

  it.each([
    ['only whole hours', [span('a', '09:00', '09:50'), span('b', '14:00', '14:50')], '00:00', ['10:00-14:00']],
    ['only from now on', [span('a', '09:00', '09:50'), span('b', '14:00', '14:50')], '10:20', ['11:00-14:00']],
    ['not less than two hours', [span('a', '09:00', '09:50'), span('b', '11:50', '12:40')], '00:00', []],
    ['not before the first nor after the last', [span('a', '14:00', '14:50')], '00:00', []],
    ['not under a longer session', [span('a', '09:00', '13:00'), span('b', '09:30', '10:00'), span('c', '14:00', '15:00')], '00:00', []],
  ])('AC-7 · the free time, %s', (_, spans, now, times) => {
    // Act
    const free = freeTimes(spans, minutesOf(now))

    // Assert
    expect(free.map(({ start, end }) => `${timeOf(start)}-${timeOf(end)}`)).toEqual(times)
  })

  it.each([
    ['of two months', '2026-12-28', '28 de dezembro a 3 de janeiro'],
    ['of one month', '2026-12-07', '7 a 13 de dezembro'],
    ['of the next year', '2027-01-04', '4 a 10 de janeiro de 2027'],
    ['of two years, the first not the current one', '2027-12-27', '27 de dezembro de 2027 a 2 de janeiro de 2028'],
  ])('AC-1 · the title of a week %s', (_, monday, title) => {
    // Act
    const shown = weekTitle(monday, '2026-12-30')

    // Assert
    expect(shown).toBe(title)
  })

  it.each([
    ['AC-1 · a column', () => columnTitle('2026-12-28', TODAY), 'Seg 28'],
    ['AC-1 · the column of today', () => columnTitle(TODAY, TODAY), 'Hoje, 30'],
    ['AC-5 · a day', () => dayTitle(TODAY, TODAY), 'Quarta, 30 de dezembro'],
    ['AC-5 · a day of another year', () => dayTitle('2027-01-02', TODAY), 'Sábado, 2 de janeiro de 2027'],
    ['AC-8 · a month', () => monthTitle(TODAY, TODAY), 'Dezembro'],
    ['AC-8 · a month of another year', () => monthTitle('2027-03-02', TODAY), 'Março de 2027'],
  ])('%s has its title', (_, titleOf, title) => {
    // Act
    const shown = titleOf()

    // Assert
    expect(shown).toBe(title)
  })
})
