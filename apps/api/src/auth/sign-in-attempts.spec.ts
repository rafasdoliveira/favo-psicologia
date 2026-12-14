import { RateLimiter } from '../common/rate-limiter.service'
import { SignInAttempts } from './sign-in-attempts'

const MINUTE = 60_000
const EMAIL = 'ana@exemplo.com'
const IP = '10.0.0.1'

function failures(attempts: SignInAttempts, count: number, at: (i: number) => number, email = EMAIL) {
  for (let i = 0; i < count; i++) {
    const ticket = attempts.reserve(email, `10.0.0.${i}`, at(i))
    if (ticket) attempts.fail(ticket)
  }
}

describe('SignInAttempts', () => {
  it('AC-11 · refuses the sixth attempt of an e-mail while five are still being checked', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    for (let i = 0; i < 5; i++) attempts.reserve(EMAIL, `10.0.0.${i}`, 0)

    // Act
    const ticket = attempts.reserve(EMAIL, '10.0.1.1', 0)

    // Assert
    expect(ticket).toBeNull()
  })

  it('AC-11 · refuses the twenty-first attempt of an IP while twenty are still being checked', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    for (let i = 0; i < 20; i++) attempts.reserve(`pessoa${i}@exemplo.com`, IP, 0)

    // Act
    const ticket = attempts.reserve('outra@exemplo.com', IP, 0)

    // Assert
    expect(ticket).toBeNull()
  })

  it('AC-11 · keeps the e-mail blocked until 15 minutes after the fifth failure', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    failures(attempts, 5, (i) => i * 3 * MINUTE)
    const fifth = 12 * MINUTE

    // Act
    const ticket = attempts.reserve(EMAIL, '10.0.1.1', fifth + 15 * MINUTE - 1)

    // Assert
    expect(ticket).toBeNull()
  })

  it('AC-11 · unblocks the e-mail 15 minutes after the fifth failure', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    failures(attempts, 5, (i) => i * 3 * MINUTE)
    const fifth = 12 * MINUTE

    // Act
    const ticket = attempts.reserve(EMAIL, '10.0.1.1', fifth + 15 * MINUTE)

    // Assert
    expect(ticket).not.toBeNull()
  })

  it('AC-11 · does not count a correct password as a failure', () => {
    // Arrange
    const attempts = new SignInAttempts(new RateLimiter())
    failures(attempts, 4, () => 0)
    const correct = attempts.reserve(EMAIL, '10.0.0.9', 0)
    attempts.succeed(correct!)

    // Act
    const ticket = attempts.reserve(EMAIL, '10.0.0.10', 0)

    // Assert
    expect(ticket).not.toBeNull()
  })
})
