import { describe, expect, it } from 'vitest'
import { completeTyped, fromCalendar, fromTyped, toCalendar, toTyped } from './dates'

describe('dates', () => {
  it.each([
    ['01/03/2026', '2026-03-01'],
    ['31/02/2026', '2026-02-31'],
    ['01/03', '01/03'],
    ['', ''],
  ])('%j typed is kept as %j and shown as it was typed', (typed, kept) => {
    // Act
    const value = fromTyped(typed)

    // Assert
    expect(value).toBe(kept)
    expect(toTyped(value)).toBe(typed)
  })

  it.each([
    ['1/3/2026', '01/03/2026'],
    ['01/03/2026', '01/03/2026'],
    ['1/3', '1/3'],
  ])('%j is completed as %j', (typed, completed) => {
    // Act
    const result = completeTyped(typed)

    // Assert
    expect(result).toBe(completed)
  })

  it.each(['2026-01-01', '2026-12-31', '1900-01-01', '0026-12-15', '2018-11-04'])('%s goes to the calendar and back as the same day', (date) => {
    // Act
    const result = fromCalendar(toCalendar(date))

    // Assert
    expect(result).toBe(date)
  })
})
