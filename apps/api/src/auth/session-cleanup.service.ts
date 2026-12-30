import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import { BackgroundWork } from '../common/background-work'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { IDLE_LIMIT_MS, SESSION_LIMIT_MS } from './session.service'

const DAY_MS = 24 * 60 * 60 * 1000
/** Time to look into a suspicious access before its trace goes away (owner's decision, #102). */
export const RETENTION_MS = 30 * DAY_MS

/** Removes the sessions that ended or expired more than 30 days ago, when the API starts and once a day. */
@Injectable()
export class SessionCleanupService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SessionCleanupService.name)
  private readonly background = new BackgroundWork(this.logger)
  private timer?: NodeJS.Timeout

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    this.start()
    this.timer = setInterval(() => this.start(), DAY_MS)
  }

  onModuleDestroy() {
    clearInterval(this.timer)
    return this.background.whenIdle()
  }

  /**
   * A removed token is refused like a replaced one, so the reuse rule (SPEC-002, AC-6) loses nothing: its session
   * was already over. Two instances may clean at once, since each statement only removes what is still there.
   */
  async clean(now = new Date()) {
    const limit = now.getTime() - RETENTION_MS
    const finished = Prisma.sql`(
      s.ended_at < ${new Date(limit)}
      OR s.last_used_at < ${new Date(limit - IDLE_LIMIT_MS)}
      OR s.created_at < ${new Date(limit - SESSION_LIMIT_MS)}
    )`
    await this.prisma.$executeRaw`DELETE FROM refresh_tokens t USING sessions s WHERE s.id = t.session_id AND ${finished}`
    // The last session of each account stays: the platform admin reads the last access from it (SPEC-017, AC-1)
    const removed = await this.prisma.$executeRaw`
      DELETE FROM sessions s
      WHERE ${finished}
        AND (s.account_id IS NULL OR EXISTS (
          SELECT 1 FROM sessions later
          WHERE later.account_id = s.account_id AND (later.last_used_at, later.id) > (s.last_used_at, s.id)
        ))`
    if (removed > 0) this.logger.log(`Removed ${removed} finished sessions`)
  }

  private start() {
    this.background.run('clean up the sessions', () => this.clean())
  }
}
