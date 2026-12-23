import { describe, expect, it } from 'vitest'
import { positionQuery, readPosition, withPosition } from './page-param'

describe('page-param', () => {
  it.each([
    ['', { page: 1, size: 10 }],
    ['?page=3&size=20', { page: 3, size: 20 }],
    ['?page=2&size=50', { page: 2, size: 50 }],
    ['?page=0&size=30', { page: 1, size: 10 }],
    ['?page=abc&size=100', { page: 1, size: 10 }],
  ])('#125 · reads %s as %o', (search, position) => {
    // Act
    const read = readPosition(new URLSearchParams(search))

    // Assert
    expect(read).toEqual(position)
  })

  it.each([
    [{ page: 1, size: 10 }, ''],
    [{ page: 2, size: 10 }, '?page=2'],
    [{ page: 1, size: 20 }, '?size=20'],
    [{ page: 3, size: 50 }, '?page=3&size=50'],
  ] as const)('#125 · writes %o as "%s", without what is the default', (position, query) => {
    // Act
    const written = positionQuery(position)

    // Assert
    expect(written).toBe(query)
  })

  it('#125 · changes the position of a list keeping its filters', () => {
    // Act
    const next = withPosition(new URLSearchParams('status=closed&page=4&size=20'), { page: 1, size: 50 })

    // Assert
    expect(next.toString()).toBe('status=closed&size=50')
  })
})
