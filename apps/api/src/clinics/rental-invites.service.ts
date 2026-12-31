import { ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { INVITE_DAYS, ROOM_MESSAGES, TOO_MANY_ATTEMPTS } from '@favo/shared'
import type { RentalInvite } from '@favo/shared'
import { isUniqueViolation } from '../auth/sign-up.service'
import { hashToken, newToken } from '../auth/tokens'
import { RateLimiter } from '../common/rate-limiter.service'
import { escapeHtml } from '../mail/html'
import { type MailMessage, MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'

const DAY_MS = 24 * 60 * 60 * 1000
/** The e-mail goes to whoever the clinic types, with a name it chose: enough for its renters, not to send to a list. */
const INVITES_PER_DAY = 30

/** SPEC-035: the invitation of a renter to see the own rentals, and the link that accepts it. */
@Injectable()
export class RentalInvitesService {
  private readonly logger = new Logger(RentalInvitesService.name)
  private readonly appUrl: string

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly limiter: RateLimiter,
    config: ConfigService,
  ) {
    this.appUrl = config.get<string>('APP_URL', 'http://localhost:5173')
  }

  /** Before anything is saved, so the person knows it was not. */
  countOne(accountId: string) {
    if (this.limiter.consume(`rental-invites:${accountId}`, INVITES_PER_DAY, DAY_MS)) return
    throw new HttpException({ message: TOO_MANY_ATTEMPTS }, HttpStatus.TOO_MANY_REQUESTS)
  }

  /** What is stored of an invitation; another one voids the link before it (AC-27). */
  newInvite() {
    const { token, tokenHash } = newToken()
    return { token, stored: { inviteTokenHash: tokenHash, inviteExpiresAt: new Date(Date.now() + INVITE_DAYS * DAY_MS) } }
  }

  /** Waited for, unlike the other e-mails: the clinic is told when it does not go out (AC-28). */
  async send(accountId: string, renterId: string, email: string, token: string) {
    try {
      await this.mail.send(inviteEmail(email, await this.placeName(accountId), `${this.appUrl}/rental-invite?token=${token}`))
      return true
    } catch (error) {
      this.logger.error(`Failed to send an invitation (${error instanceof Error ? error.name : 'unknown'})`)
      // The list does not say it was sent; a newer one stays
      await this.prisma.renter.updateMany({ where: { id: renterId, accountId, inviteTokenHash: hashToken(token) }, data: { inviteTokenHash: null, inviteExpiresAt: null } })
      return false
    }
  }

  async read(accountId: string, token: string): Promise<RentalInvite> {
    const renter = await this.find(accountId, token)
    return { placeName: await this.placeName(renter.accountId) }
  }

  async accept(accountId: string, token: string) {
    const renter = await this.find(accountId, token)
    const { count } = await this.prisma.renter
      .updateMany({
        // Used by another account, or voided, since it was read
        where: { id: renter.id, inviteTokenHash: hashToken(token), linkedAccountId: null, inviteExpiresAt: { gt: new Date() } },
        data: { linkedAccountId: accountId, linkedAt: new Date(), inviteTokenHash: null, inviteExpiresAt: null },
      })
      .catch((error: unknown) => {
        if (!isUniqueViolation(error)) throw error
        throw new ConflictException({ message: ROOM_MESSAGES.alreadyLinked })
      })
    if (count === 0) throw invalidInvite()
  }

  /** The record a link is for, or the reason it cannot be accepted by this account (AC-30). */
  private async find(accountId: string, token: string) {
    const renter = await this.prisma.renter.findUnique({ where: { inviteTokenHash: hashToken(token) }, select: { id: true, accountId: true, inviteExpiresAt: true } })
    if (!renter?.inviteExpiresAt || renter.inviteExpiresAt <= new Date()) throw invalidInvite()
    if (renter.accountId === accountId) throw new ConflictException({ message: ROOM_MESSAGES.ownInvite })
    const linked = await this.prisma.renter.count({ where: { accountId: renter.accountId, linkedAccountId: accountId } })
    if (linked > 0) throw new ConflictException({ message: ROOM_MESSAGES.alreadyLinked })
    return renter
  }

  private async placeName(accountId: string) {
    const { name, clinicPlace } = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { name: true, clinicPlace: { select: { name: true } } } })
    return clinicPlace?.name ?? name
  }
}

const invalidInvite = () => new NotFoundException({ message: ROOM_MESSAGES.invalidInvite })

function inviteEmail(to: string, typedName: string, link: string): MailMessage {
  // A line break in the subject would be read as another header
  const place = typedName.replace(/\p{Cc}+/gu, ' ')
  const intro = `${place} convidou você para ver no Favo as locações de sala que faz lá: os horários e o que está pago.`
  const access = `Você entra com a sua conta de psicólogo no Favo, ou cria uma. O link vale por ${INVITE_DAYS} dias.`
  const ignore = 'Se você não aluga uma sala nesse local, ignore este e-mail.'
  return {
    to,
    subject: `${place} convidou você para ver suas locações no Favo`,
    text: ['Olá!', '', intro, '', access, '', link, '', ignore].join('\n'),
    html: `<p>Olá!</p><p>${escapeHtml(intro)}</p><p>${access}</p><p><a href="${link}">Ver o convite</a></p><p>${ignore}</p>`,
  }
}
