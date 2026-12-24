import { BadRequestException, HttpException, HttpStatus, Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ACCOUNT_MESSAGES, AUTH_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import type { PasswordChange } from '@favo/shared'
import { hash, verify } from '@node-rs/argon2'
import { BackgroundWork } from '../common/background-work'
import { RateLimiter } from '../common/rate-limiter.service'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import type { AuthContext } from './access-token.guard'
import { passwordChangedEmail } from './auth-emails'
import { lockUser } from './password-reset.service'

const WRONG_PASSWORDS_LIMIT = 5
const WINDOW_MS = 15 * 60 * 1000

/** SPEC-018: a new password for who is signed in and knows the current one. */
@Injectable()
export class PasswordChangeService implements OnModuleDestroy {
  private readonly logger = new Logger(PasswordChangeService.name)
  private readonly appUrl: string
  private readonly background = new BackgroundWork(this.logger)

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly limiter: RateLimiter,
    config: ConfigService,
  ) {
    this.appUrl = config.get<string>('APP_URL', 'http://localhost:5173')
  }

  /** Keeps the session that asks for it and ends the others (AC-10, AC-11). */
  async change({ userId, sessionId }: AuthContext, { currentPassword, password }: PasswordChange) {
    // Counted before the slow check and forgotten if the password is right, so a burst does not pass the limit (AC-15)
    const attempts = `password-change:${userId}`
    const time = Date.now()
    if (!this.limiter.consume(attempts, WRONG_PASSWORDS_LIMIT, WINDOW_MS, time)) {
      throw new HttpException({ message: SESSION_MESSAGES.tooManySignIns }, HttpStatus.TOO_MANY_REQUESTS)
    }
    const user = await this.prisma.user
      .findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } })
      .catch((error: unknown) => {
        // A failure of ours is not a wrong password
        this.limiter.remove(attempts, time)
        throw error
      })
    if (!user?.passwordHash || !(await verify(user.passwordHash, currentPassword))) throw wrongPassword()
    this.limiter.clear(attempts)

    const passwordHash = await hash(password)
    const now = new Date()
    await this.prisma.$transaction(async (tx) => {
      // The user first, as in the reset, so the two never wait on each other in opposite order
      await lockUser(tx, userId)
      // Changed or reset since it was checked: what she typed is no longer the current password
      const { count } = await tx.user.updateMany({ where: { id: userId, passwordHash: user.passwordHash }, data: { passwordHash } })
      if (count === 0) throw wrongPassword()
      await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } })
      await tx.session.updateMany({ where: { userId, endedAt: null, id: { not: sessionId } }, data: { endedAt: now } })
    })

    const notice = passwordChangedEmail(user.email, now, `${this.appUrl}/forgot-password`)
    this.background.run('send the password-changed e-mail', () => this.mail.send(notice))
  }

  /** Resolves once every e-mail in the background is done; the shutdown waits for it. */
  whenIdle() {
    return this.background.whenIdle()
  }

  onModuleDestroy() {
    return this.whenIdle()
  }
}

function wrongPassword() {
  return new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { currentPassword: ACCOUNT_MESSAGES.wrongPassword } })
}
