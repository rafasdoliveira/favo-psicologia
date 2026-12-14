import { Logger } from '@nestjs/common'

/**
 * Work a route does after answering, so the answer takes the same time and status whether or not the work
 * happens (SPEC-001 AC-7, SPEC-003 AC-5). A failure is logged with the error name only, never its message,
 * which may carry personal data.
 */
export class BackgroundWork {
  private readonly pending = new Set<Promise<void>>()

  constructor(private readonly logger: Logger) {}

  run(kind: string, work: () => Promise<void>) {
    const running = work().catch((error: unknown) => {
      this.logger.error(`Failed to ${kind} (${error instanceof Error ? error.name : 'unknown'})`)
    })
    this.pending.add(running)
    void running.finally(() => this.pending.delete(running))
  }

  /** Resolves once no work is left, including work started while waiting; the shutdown waits for it. */
  async whenIdle() {
    while (this.pending.size) await Promise.all(this.pending)
  }
}
