import { Injectable } from '@nestjs/common'
import { RateLimiter } from '../common/rate-limiter.service'

const WINDOW_MS = 15 * 60 * 1000
const EMAIL_LIMIT = 5
const IP_LIMIT = 20

/**
 * Failed sign-ins per e-mail and per IP (SPEC-002, AC-11). Reaching the limit starts a block of 15 minutes
 * from that failure, so it lasts the full time even when the first failures leave the window earlier.
 */
@Injectable()
export class SignInAttempts {
  constructor(private readonly limiter: RateLimiter) {}

  isBlocked(email: string, ip: string, now = Date.now()) {
    return (
      this.limiter.count(blockKey('email', email), WINDOW_MS, now) > 0 ||
      this.limiter.count(blockKey('ip', ip), WINDOW_MS, now) > 0
    )
  }

  recordFailure(email: string, ip: string, now = Date.now()) {
    this.recordOne('email', email, EMAIL_LIMIT, now)
    this.recordOne('ip', ip, IP_LIMIT, now)
  }

  clear(email: string) {
    this.limiter.clear(failureKey('email', email))
  }

  private recordOne(kind: string, value: string, limit: number, now: number) {
    const key = failureKey(kind, value)
    this.limiter.record(key, now)
    if (this.limiter.count(key, WINDOW_MS, now) >= limit) {
      this.limiter.record(blockKey(kind, value), now)
      this.limiter.clear(key)
    }
  }
}

function failureKey(kind: string, value: string) {
  return `sign-in-failure:${kind}:${value}`
}

function blockKey(kind: string, value: string) {
  return `sign-in-block:${kind}:${value}`
}
