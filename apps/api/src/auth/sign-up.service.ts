import { ConflictException, GoneException, BadRequestException, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  AUTH_MESSAGES,
  ConfirmEmailResponse,
  MessageResponse,
  SIGN_UP_MESSAGES,
  SignUpData,
  TERMS_VERSION,
} from '@favo/shared'
import { hash } from '@node-rs/argon2'
import { Prisma } from '../generated/prisma/client'
import { MailMessage, MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { accountExistsEmail, confirmationEmail } from './auth-emails'
import { hashToken, newToken } from './tokens'

const LINK_VALIDITY_MS = 24 * 60 * 60 * 1000

/** SPEC-001: sign-up, the e-mail confirmation link and its resending. */
@Injectable()
export class SignUpService {
  private readonly logger = new Logger(SignUpService.name)
  private readonly appUrl: string

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.appUrl = config.get<string>('APP_URL', 'http://localhost:5173')
  }

  async signUp(data: SignUpData): Promise<MessageResponse> {
    const sent = { message: AUTH_MESSAGES.signUpSent(data.email) }
    // Hashed before looking up the e-mail, so a registered address takes as long as a new one (AC-8)
    const passwordHash = await hash(data.password)
    if (await this.warnIfRegistered(data.email)) return sent
    await this.rejectTakenCrp(data.crp)

    const { token, tokenHash } = newToken()
    try {
      await this.prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          crp: data.crp,
          passwordHash,
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          memberships: { create: { role: 'owner', account: { create: { name: data.name } } } },
          confirmationTokens: { create: { tokenHash, expiresAt: this.linkExpiry() } },
        },
      })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      // Another sign-up with the same e-mail or CRP was stored between the checks and the insert
      if (await this.warnIfRegistered(data.email)) return sent
      await this.rejectTakenCrp(data.crp)
      throw error
    }
    await this.sendSafely(confirmationEmail(data.email, this.confirmationLink(token)), 'confirmation e-mail')
    return sent
  }

  async confirmEmail(token: string): Promise<ConfirmEmailResponse> {
    const record = await this.prisma.emailConfirmationToken.findUnique({ where: { tokenHash: hashToken(token) } })
    if (!record || record.usedAt) throw invalidLink()
    if (record.expiresAt <= new Date()) {
      throw new GoneException({ result: 'expired', message: AUTH_MESSAGES.linkExpired })
    }

    const now = new Date()
    const confirmed = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.emailConfirmationToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      })
      if (claimed.count === 0) return false
      await tx.user.update({ where: { id: record.userId }, data: { emailConfirmedAt: now } })
      return true
    })
    if (!confirmed) throw invalidLink()
    return { result: 'confirmed', message: AUTH_MESSAGES.emailConfirmed }
  }

  async resendConfirmation(email: string): Promise<MessageResponse> {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, emailConfirmedAt: true } })
    if (user && !user.emailConfirmedAt) await this.sendNewLink(user.id, email)
    return { message: AUTH_MESSAGES.resendSent(email) }
  }

  /** AC-8: a registered e-mail gets the answer of a new sign-up, and its owner gets an e-mail instead. */
  private async warnIfRegistered(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, emailConfirmedAt: true } })
    if (!user) return false
    if (user.emailConfirmedAt) {
      await this.sendSafely(accountExistsEmail(email, `${this.appUrl}/sign-in`), 'account-exists e-mail')
    } else {
      await this.sendNewLink(user.id, email)
    }
    return true
  }

  private async rejectTakenCrp(crp: string) {
    const taken = await this.prisma.user.count({ where: { crp } })
    if (taken) {
      throw new ConflictException({ message: SIGN_UP_MESSAGES.crpTaken, fields: { crp: SIGN_UP_MESSAGES.crpTaken } })
    }
  }

  /** A new link voids every earlier one of the user (AC-7). */
  private async sendNewLink(userId: string, email: string) {
    const { token, tokenHash } = newToken()
    const now = new Date()
    await this.prisma.$transaction([
      this.prisma.emailConfirmationToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } }),
      this.prisma.emailConfirmationToken.create({ data: { userId, tokenHash, expiresAt: this.linkExpiry() } }),
    ])
    await this.sendSafely(confirmationEmail(email, this.confirmationLink(token)), 'confirmation e-mail')
  }

  /** AC-13: a failure of the e-mail provider does not undo the sign-up; the log never names the recipient. */
  private async sendSafely(message: MailMessage, kind: string) {
    try {
      await this.mail.send(message)
    } catch (error) {
      this.logger.error(`Failed to send the ${kind} (${error instanceof Error ? error.name : 'unknown'})`)
    }
  }

  private confirmationLink(token: string) {
    return `${this.appUrl}/confirm-email?token=${token}`
  }

  private linkExpiry() {
    return new Date(Date.now() + LINK_VALIDITY_MS)
  }
}

function invalidLink() {
  return new BadRequestException({ result: 'invalid', message: AUTH_MESSAGES.linkInvalid })
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}
