import { RateLimiter } from './rate-limiter.service'

const WINDOW = 15 * 60 * 1000

describe('RateLimiter', () => {
  it('allows events up to the limit and refuses the next one', () => {
    // Arrange
    const limiter = new RateLimiter()
    for (let i = 0; i < 5; i++) limiter.consume('sign-up:1.1.1.1', 5, WINDOW, 1000 + i)

    // Act
    const allowed = limiter.consume('sign-up:1.1.1.1', 5, WINDOW, 2000)

    // Assert
    expect(allowed).toBe(false)
  })

  it('allows again once the oldest event leaves the window', () => {
    // Arrange
    const limiter = new RateLimiter()
    for (let i = 0; i < 5; i++) limiter.consume('k', 5, WINDOW, 1000 + i)

    // Act
    const allowed = limiter.consume('k', 5, WINDOW, 1000 + WINDOW + 1)

    // Assert
    expect(allowed).toBe(true)
  })

  it('counts each key apart', () => {
    // Arrange
    const limiter = new RateLimiter()
    for (let i = 0; i < 5; i++) limiter.consume('a', 5, WINDOW, 1000)

    // Act
    const allowed = limiter.consume('b', 5, WINDOW, 1000)

    // Assert
    expect(allowed).toBe(true)
  })

  it('forgets a key after clear', () => {
    // Arrange
    const limiter = new RateLimiter()
    limiter.record('k', 1000)
    limiter.clear('k')

    // Act
    const count = limiter.count('k', WINDOW, 1000)

    // Assert
    expect(count).toBe(0)
  })

  it('keeps the events of a longer window when a shorter one triggers the periodic cleanup', () => {
    // Arrange
    const limiter = new RateLimiter()
    limiter.consume('long', 5, WINDOW, 0)
    for (let i = 0; i < 1000; i++) limiter.consume(`short:${i}`, 5, 1000, 5000)

    // Act
    const count = limiter.count('long', WINDOW, 5000)

    // Assert
    expect(count).toBe(1)
  })
})
