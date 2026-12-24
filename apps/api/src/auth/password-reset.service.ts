import { BadRequestException, GoneException, Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { MessageResponse, PASSWORD_RESET_MESSAGES } from '@favo/shared'
import { hash } from '@node-rs/argon2'
import { MailService } from '../mail/mail.service'
import { BackgroundWork } from '../common/background-work'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { passwordChangedEmail, passwordResetEmail } from './auth-emails'
import { hashToken, newToken } from './tokens'

const HOUR_MS = 60 * 60 * 1000
const LINK_VALIDITY_MS = HOUR_MS
const LINKS_PER_EMAIL_PER_HOUR = 3

/** SPEC-003: the link to create a new password, and the new password. */
@Injectable()
export class PasswordResetService implements OnModuleDestroy {
  private readonly logger = new Logger(PasswordResetService.name)
  private readonly appUrl: string
  private readonly background = new BackgroundWork(this.logger)

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.appUrl = config.get<string>('APP_URL', 'http://localhost:5173')
  }

  /**
   * Always the same answer, given before the account is even looked up: awaiting the lookup and the link would
   * make the answer slower, or a database failure a 500, only for e-mails with an account (AC-1, AC-5, AC-9).
   */
  forgotPassword(email: string): MessageResponse {
    this.background.run('issue the reset link', () => this.issueLink(email))
    return { message: PASSWORD_RESET_MESSAGES.sent(email) }
  }

  /** Resolves once every link and e-mail in the background is done; the shutdown waits for it. */
  whenIdle() {
    return this.background.whenIdle()
  }

  onModuleDestroy() {
    return this.whenIdle()
  }

  async resetPassword(token: string, password: string): Promise<MessageResponse> {
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } })
    if (!record || record.usedAt) throw invalidLink()
    if (record.expiresAt <= new Date()) {
      throw new GoneException({ result: 'expired', message: PASSWORD_RESET_MESSAGES.linkExpired })
    }

    const passwordHash = await hash(password)
    const now = new Date()
    const email = await this.prisma.$transaction(async (tx) => {
      // The user first, as when issuing a link, so the two never wait on each other in opposite order
      await lockUser(tx, record.userId)
      const user = await tx.user.findUniqueOrThrow({ where: { id: record.userId }, select: ACTIVITY })
      // Deactivated after the link was sent: no reset, as no link goes to them (AC-5)
      if (!isActive(user)) return null
      // Claimed only if still unused and in time, so two submissions of one link cannot both win (AC-7)
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      })
      if (claimed.count === 0) return null
      // The link proves control of the address (SPEC-003, Risks)
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, emailConfirmedAt: user.emailConfirmedAt ?? now },
      })
      await tx.passwordResetToken.updateMany({ where: { userId: record.userId, usedAt: null }, data: { usedAt: now } })
      await tx.session.updateMany({ where: { userId: record.userId, endedAt: null }, data: { endedAt: now } })
      return user.email
    })
    if (!email) throw invalidLink()

    const notice = passwordChangedEmail(email, now, `${this.appUrl}/forgot-password`)
    this.background.run('send the password-changed e-mail', () => this.mail.send(notice))
    return { message: PASSWORD_RESET_MESSAGES.passwordChanged }
  }

  /** A new link voids the earlier ones (AC-2); past 3 links in an hour, no more go out (AC-9). */
  private async issueLink(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, ...ACTIVITY } })
    if (!user || !isActive(user)) return
    const userId = user.id
    const { token, tokenHash } = newToken()
    const now = new Date()
    const created = await this.prisma.$transaction(async (tx) => {
      // Locks the user so simultaneous requests count and void the links one at a time
      await lockUser(tx, userId)
      const recent = await tx.passwordResetToken.count({
        where: { userId, createdAt: { gt: new Date(now.getTime() - HOUR_MS) } },
      })
      if (recent >= LINKS_PER_EMAIL_PER_HOUR) return false
      await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } })
      await tx.passwordResetToken.create({
        data: { userId, tokenHash, createdAt: now, expiresAt: new Date(now.getTime() + LINK_VALIDITY_MS) },
      })
      return true
    })
    if (!created) return
    const link = `${this.appUrl}/reset-password?token=${token}`
    this.background.run('send the reset e-mail', () => this.mail.send(passwordResetEmail(email, link)))
  }
}

const ACTIVITY = {
  email: true,
  active: true,
  platformAdmin: true,
  emailConfirmedAt: true,
  memberships: { select: { account: { select: { active: true } } } },
} as const

/** The accounts of a platform admin do not count, as in the sign-in (SPEC-014, AC-12). */
function isActive(user: { active: boolean; platformAdmin: boolean; memberships: { account: { active: boolean } }[] }) {
  return user.active && (user.platformAdmin || user.memberships.every((membership) => membership.account.active))
}

/** Whatever writes the password or its links locks the user first. */
export function lockUser(tx: Prisma.TransactionClient, userId: string) {
  return tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`
}

function invalidLink() {
  return new BadRequestException({ result: 'invalid', message: PASSWORD_RESET_MESSAGES.linkInvalid })
}
