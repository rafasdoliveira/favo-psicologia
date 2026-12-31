import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import { BackgroundWork } from '../common/background-work'
import { type MailMessage, MailRefused, MailService } from './mail.service'

/** Resend takes 2 requests a second from an account; this leaves some for the e-mails that do not wait here. */
export const PACE_MS = 600
/** Before the second and the third attempt. */
export const RETRY_AFTER_MS = [2_000, 10_000]

/** Sends many e-mails one after another, each up to three times, instead of all at once, which the provider refuses. */
@Injectable()
export class MailQueue implements OnModuleDestroy {
  private readonly background = new BackgroundWork(new Logger(MailQueue.name))
  private last: Promise<unknown> = Promise.resolve()
  private nextAt = 0

  constructor(private readonly mail: MailService) {}

  onModuleDestroy() {
    return this.whenIdle()
  }

  whenIdle() {
    return this.background.whenIdle()
  }

  /** `build` runs after the answer of the route; one e-mail that fails does not stop the others. */
  add(kind: string, build: () => Promise<MailMessage[]>) {
    this.background.run(kind, async () => {
      for (const message of await build()) {
        const sending = this.last.then(() => this.deliver(message))
        this.last = sending.catch(() => undefined)
        this.background.run(kind, () => sending)
      }
    })
  }

  pause(ms: number) {
    return ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve()
  }

  /** Only what may pass is tried again: too many requests, or the provider failing. */
  private async deliver(message: MailMessage) {
    for (const retryAfter of [...RETRY_AFTER_MS, null]) {
      await this.pause(this.nextAt - Date.now())
      this.nextAt = Date.now() + PACE_MS
      try {
        return await this.mail.send(message)
      } catch (error) {
        const mayPass = error instanceof MailRefused && (error.status === 429 || error.status >= 500)
        if (retryAfter === null || !mayPass) throw error
        await this.pause(retryAfter)
      }
    }
  }
}
