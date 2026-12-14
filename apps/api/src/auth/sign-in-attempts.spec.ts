import { RateLimiter } from '../common/rate-limiter.service'
import { SignInAttempts } from './sign-in-attempts'

const MINUTE = 60_000
const EMAIL = 'ana@exemplo.com'
const IP = '10.0.0.1'


describe('SignInAttempts', () => {
  it('AC-11 · blocks an e-mail at its fifth failure in 15 minutes', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    for (let i = 0; i < 5; i++) attempts.recordFailure(EMAIL, `10.0.0.${i}`, i * MINUTE)

    // Act
    const blocked = attempts.isBlocked(EMAIL, '10.0.1.1', 4 * MINUTE)

    // Assert
    expect(blocked).toBe(true)
  })

  it('AC-11 · keeps the e-mail blocked until 15 minutes after the fifth failure', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    for (let i = 0; i < 5; i++) attempts.recordFailure(EMAIL, `10.0.0.${i}`, i * 3 * MINUTE)
    const fifth = 12 * MINUTE

    // Act
    const blocked = attempts.isBlocked(EMAIL, '10.0.1.1', fifth + 15 * MINUTE - 1)

    // Assert
    expect(blocked).toBe(true)
  })

  it('AC-11 · unblocks the e-mail 15 minutes after the fifth failure', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    for (let i = 0; i < 5; i++) attempts.recordFailure(EMAIL, `10.0.0.${i}`, i * 3 * MINUTE)
    const fifth = 12 * MINUTE

    // Act
    const blocked = attempts.isBlocked(EMAIL, '10.0.1.1', fifth + 15 * MINUTE)

    // Assert
    expect(blocked).toBe(false)
  })

  it('AC-11 · does not block an e-mail with 4 failures', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    for (let i = 0; i < 4; i++) attempts.recordFailure(EMAIL, `10.0.0.${i}`, 0)

    // Act
    const blocked = attempts.isBlocked(EMAIL, '10.0.1.1', 0)

    // Assert
    expect(blocked).toBe(false)
  })

  it('AC-11 · blocks an IP at its twentieth failure in 15 minutes, for any e-mail', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    for (let i = 0; i < 20; i++) attempts.recordFailure(`pessoa${i}@exemplo.com`, IP, i * 1000)

    // Act
    const blocked = attempts.isBlocked('outra@exemplo.com', IP, 20_000)

    // Assert
    expect(blocked).toBe(true)
  })

  it('forgets the failures of an e-mail after a successful sign-in', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    for (let i = 0; i < 4; i++) attempts.recordFailure(EMAIL, `10.0.0.${i}`, 0)
    attempts.clear(EMAIL)
    attempts.recordFailure(EMAIL, '10.0.0.9', 0)

    // Act
    const blocked = attempts.isBlocked(EMAIL, '10.0.1.1', 0)

    // Assert
    expect(blocked).toBe(false)
  })
})
