import { Injectable } from '@nestjs/common'

const SWEEP_EVERY = 1000

/**
 * Counts events per key in a sliding window, in memory. One API instance only: with more than one,
 * the counters move to a shared store (see docs/agents/current-state.md).
 */
@Injectable()
export class RateLimiter {
  private readonly events = new Map<string, number[]>()
  private calls = 0

  /** Counts the event and says whether it is within the limit; an event over the limit is not counted. */
  consume(key: string, limit: number, windowMs: number, now = Date.now()) {
    if (this.count(key, windowMs, now) >= limit) return false
    this.record(key, now)
    return true
  }

  count(key: string, windowMs: number, now = Date.now()) {
    this.sweepSometimes(windowMs, now)
    const recent = (this.events.get(key) ?? []).filter((time) => time > now - windowMs)
    if (recent.length) this.events.set(key, recent)
    else this.events.delete(key)
    return recent.length
  }

  record(key: string, now = Date.now()) {
    this.events.set(key, [...(this.events.get(key) ?? []), now])
  }

  /** The time of the oldest event still in the window, to say when the limit ends. */
  oldest(key: string, windowMs: number, now = Date.now()) {
    return (this.events.get(key) ?? []).find((time) => time > now - windowMs)
  }

  clear(key: string) {
    this.events.delete(key)
  }

  private sweepSometimes(windowMs: number, now: number) {
    if (++this.calls % SWEEP_EVERY) return
    for (const [key, times] of this.events) {
      if (!times.some((time) => time > now - windowMs)) this.events.delete(key)
    }
  }
}
