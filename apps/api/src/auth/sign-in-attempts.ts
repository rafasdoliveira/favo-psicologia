import { Injectable } from '@nestjs/common'
import { RateLimiter } from '../common/rate-limiter.service'

const WINDOW_MS = 15 * 60 * 1000
const EMAIL_LIMIT = 5
const IP_LIMIT = 20

/** An attempt counted as a failure until the password is checked. */
export interface SignInTicket {
  email: string
  ip: string
  time: number
}

/**
 * Failed sign-ins per e-mail and per IP (SPEC-002, AC-11).
 *
 * Each attempt is counted when it arrives, before the slow password check, and taken back if the password is
 * right: counting only after the check would let a burst of simultaneous attempts pass the limit. Reaching the
 * limit starts a block of 15 minutes from that failure, so it lasts the full time even when the first failures
 * leave the window earlier.
 */
@Injectable()
export class SignInAttempts {
  constructor(private readonly limiter: RateLimiter) {}

  /** Counts the attempt, or returns null when the e-mail or the IP is blocked. */
  reserve(email: string, ip: string, now = Date.now()): SignInTicket | null {
    const blocked =
      this.limiter.count(blockKey('email', email), WINDOW_MS, now) > 0 ||
      this.limiter.count(blockKey('ip', ip), WINDOW_MS, now) > 0 ||
      this.limiter.count(failureKey('email', email), WINDOW_MS, now) >= EMAIL_LIMIT ||
      this.limiter.count(failureKey('ip', ip), WINDOW_MS, now) >= IP_LIMIT
    if (blocked) return null
    this.limiter.record(failureKey('email', email), now)
    this.limiter.record(failureKey('ip', ip), now)
    return { email, ip, time: now }
  }

  /** The password was wrong: the attempt stays counted, and the limit starts the block. */
  fail(ticket: SignInTicket, now = ticket.time) {
    this.blockAtLimit('email', ticket.email, EMAIL_LIMIT, now)
    this.blockAtLimit('ip', ticket.ip, IP_LIMIT, now)
  }

  /** The password was right: the attempt is taken back and the e-mail's earlier failures are forgotten. */
  succeed(ticket: SignInTicket) {
    this.limiter.clear(failureKey('email', ticket.email))
    this.limiter.remove(failureKey('ip', ticket.ip), ticket.time)
  }

  private blockAtLimit(kind: string, value: string, limit: number, now: number) {
    const key = failureKey(kind, value)
    if (this.limiter.count(key, WINDOW_MS, now) < limit) return
    this.limiter.record(blockKey(kind, value), now)
    this.limiter.clear(key)
  }
}

function failureKey(kind: string, value: string) {
  return `sign-in-failure:${kind}:${value}`
}

function blockKey(kind: string, value: string) {
  return `sign-in-block:${kind}:${value}`
}
