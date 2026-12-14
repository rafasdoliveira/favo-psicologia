import { BadRequestException, GoneException, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { MessageResponse, PASSWORD_RESET_MESSAGES } from '@favo/shared'
import { hash } from '@node-rs/argon2'
import { MailService } from '../mail/mail.service'
import { sendInBackground } from '../mail/send-in-background'
import { PrismaService } from '../prisma/prisma.service'
import { passwordChangedEmail, passwordResetEmail } from './auth-emails'
import { hashToken, newToken } from './tokens'

const HOUR_MS = 60 * 60 * 1000
const LINK_VALIDITY_MS = HOUR_MS
const LINKS_PER_EMAIL_PER_HOUR = 3

/** SPEC-003: the link to create a new password, and the new password. */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name)
  private readonly appUrl: string

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.appUrl = config.get<string>('APP_URL', 'http://localhost:5173')
  }

  /** Always the same answer, so it does not tell which e-mails have an account (AC-1, AC-5, AC-9). */
  async forgotPassword(email: string): Promise<MessageResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, active: true, memberships: { select: { account: { select: { active: true } } } } },
    })
    const active = user?.active && user.memberships.every((membership) => membership.account.active)
    if (user && active) await this.sendNewLink(user.id, email)
    return { message: PASSWORD_RESET_MESSAGES.sent(email) }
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
      // Claimed only if still unused, so two submissions of one link cannot both change the password (AC-7)
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      })
      if (claimed.count === 0) return null
      const user = await tx.user.update({ where: { id: record.userId }, data: { passwordHash } })
      // The link proves control of the address (SPEC-003, Risks)
      if (!user.emailConfirmedAt) await tx.user.update({ where: { id: user.id }, data: { emailConfirmedAt: now } })
      await tx.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } })
      await tx.session.updateMany({ where: { userId: user.id, endedAt: null }, data: { endedAt: now } })
      return user.email
    })
    if (!email) throw invalidLink()

    const notice = passwordChangedEmail(email, now, `${this.appUrl}/forgot-password`)
    sendInBackground(this.mail, this.logger, notice, 'password-changed e-mail')
    return { message: PASSWORD_RESET_MESSAGES.passwordChanged }
  }

  /** A new link voids the earlier ones (AC-2); past 3 links in an hour, no more go out (AC-9). */
  private async sendNewLink(userId: string, email: string) {
    const { token, tokenHash } = newToken()
    const now = new Date()
    const created = await this.prisma.$transaction(async (tx) => {
      // Locks the user so simultaneous requests count and void the links one at a time
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`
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
    sendInBackground(this.mail, this.logger, passwordResetEmail(email, link), 'reset e-mail')
  }
}

function invalidLink() {
  return new BadRequestException({ result: 'invalid', message: PASSWORD_RESET_MESSAGES.linkInvalid })
}
