import { ConflictException, GoneException, BadRequestException, Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  AUTH_MESSAGES,
  ConfirmEmailResponse,
  crpKey,
  MessageResponse,
  searchKey,
  SIGN_UP_MESSAGES,
  SignUpData,
  TERMS_VERSION,
} from '@favo/shared'
import { hash } from '@node-rs/argon2'
import { Prisma } from '../generated/prisma/client'
import { BackgroundWork } from '../common/background-work'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { accountExistsEmail, confirmationEmail } from './auth-emails'
import { hashToken, newToken } from './tokens'

const LINK_VALIDITY_MS = 24 * 60 * 60 * 1000

/** SPEC-001: sign-up, the e-mail confirmation link and its resending. */
@Injectable()
export class SignUpService implements OnModuleDestroy {
  private readonly logger = new Logger(SignUpService.name)
  private readonly appUrl: string
  private readonly background = new BackgroundWork(this.logger)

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
    // The CRP comes first: checked after the e-mail, a taken CRP would answer 409 only for e-mails
    // without an account, telling which e-mails are registered (AC-8)
    if (data.crp) await this.rejectTakenCrp(data.crp)
    if (await this.warnIfRegistered(data.email)) return sent

    const { token, tokenHash } = newToken()
    try {
      await this.prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          crp: data.crp,
          crpKey: data.crp && crpKey(data.crp),
          passwordHash,
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          memberships: {
            create: {
              role: 'owner',
              account: { create: { name: data.name, searchKey: searchKey(data.name), document: data.document, ...data.features } },
            },
          },
          confirmationTokens: { create: { tokenHash, expiresAt: this.linkExpiry() } },
        },
      })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      // Another sign-up with the same e-mail or CRP was stored between the checks and the insert
      if (data.crp) await this.rejectTakenCrp(data.crp)
      if (await this.warnIfRegistered(data.email)) return sent
      throw error
    }
    this.sendConfirmation(data.email, token)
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

  /**
   * Answers before the account is even looked up: awaiting the lookup and the new link would make the answer
   * slower, or a database failure a 500, only for accounts waiting for confirmation (AC-7).
   */
  resendConfirmation(email: string): MessageResponse {
    this.background.run('issue the confirmation link', async () => {
      const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, emailConfirmedAt: true } })
      if (user && !user.emailConfirmedAt) await this.sendNewLink(user.id, email)
    })
    return { message: AUTH_MESSAGES.resendSent(email) }
  }

  /** Resolves once every link and e-mail in the background is done; the shutdown waits for it. */
  whenIdle() {
    return this.background.whenIdle()
  }

  onModuleDestroy() {
    return this.whenIdle()
  }

  /** AC-8: a registered e-mail gets the answer of a new sign-up, and its owner gets an e-mail instead. */
  private async warnIfRegistered(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, emailConfirmedAt: true } })
    if (!user) return false
    if (user.emailConfirmedAt) {
      const warning = accountExistsEmail(email, `${this.appUrl}/sign-in`)
      this.background.run('send the account-exists e-mail', () => this.mail.send(warning))
    } else {
      // Not awaited: the link transaction waits behind any resend of the same user, and its time or failure would tell the account apart
      this.background.run('issue the confirmation link', () => this.sendNewLink(user.id, email))
    }
    return true
  }

  private async rejectTakenCrp(crp: string) {
    if (await this.prisma.user.count({ where: { crpKey: crpKey(crp) } })) throw crpTaken()
  }

  /** A new link voids every earlier one of the user (AC-7). */
  private async sendNewLink(userId: string, email: string) {
    const { token, tokenHash } = newToken()
    const now = new Date()
    await this.prisma.$transaction(async (tx) => {
      // Locks the user so two requests at once do not each void only the links they see (AC-7)
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`
      await tx.emailConfirmationToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } })
      await tx.emailConfirmationToken.create({ data: { userId, tokenHash, expiresAt: this.linkExpiry() } })
    })
    this.sendConfirmation(email, token)
  }

  /** Not awaited, so the answer takes the same time whether an e-mail goes out or not (AC-7, AC-8). */
  private sendConfirmation(email: string, token: string) {
    const message = confirmationEmail(email, this.confirmationLink(token))
    this.background.run('send the confirmation e-mail', () => this.mail.send(message))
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

export function crpTaken() {
  return new ConflictException({ message: SIGN_UP_MESSAGES.crpTaken, fields: { crp: SIGN_UP_MESSAGES.crpTaken } })
}

export function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}
