import { ForbiddenException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { SESSION_MESSAGES } from '@favo/shared'
import type { RefreshRefusal, SessionResponse, SessionUser, SignInRefusal } from '@favo/shared'
import { hash, verify } from '@node-rs/argon2'
import { PrismaService } from '../prisma/prisma.service'
import { SignInAttempts } from './sign-in-attempts'
import { hashToken, newToken } from './tokens'

export const ACCESS_TOKEN_SECONDS = 15 * 60
// The JWT secret may sign other tokens later (e.g. password reset): the guard accepts only this type
export const ACCESS_TOKEN_TYPE = 'access'
const IDLE_LIMIT_MS = 12 * 60 * 60 * 1000
const SESSION_LIMIT_MS = 30 * 24 * 60 * 60 * 1000

/** A session answer and the refresh token that goes only in the cookie. */
export interface IssuedSession {
  response: SessionResponse
  refreshToken: string
  expires: Date
}

const USER_WITH_ACCOUNT = {
  memberships: { include: { account: true }, orderBy: { createdAt: 'asc' as const }, take: 1 },
}

/** SPEC-002: sign-in, refresh with rotation and sign-out (ADR-024). */
@Injectable()
export class SessionService {
  // Verified when the e-mail has no account, so that answer takes as long as a wrong password (AC-10)
  private readonly dummyHash = hash('senha-de-referencia-que-nunca-confere')

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly attempts: SignInAttempts,
  ) {}

  async signIn(email: string, password: string, ip: string): Promise<IssuedSession> {
    const ticket = this.attempts.reserve(email, ip)
    if (!ticket) throw new HttpException({ message: SESSION_MESSAGES.tooManySignIns }, HttpStatus.TOO_MANY_REQUESTS)
    const user = await this.prisma.user.findUnique({ where: { email }, include: USER_WITH_ACCOUNT })
    const matches = await verify(user?.passwordHash ?? (await this.dummyHash), password)
    if (!user || !matches) {
      this.attempts.fail(ticket)
      throw new UnauthorizedException({ message: SESSION_MESSAGES.wrongCredentials })
    }
    this.attempts.succeed(ticket)

    if (!user.emailConfirmedAt) throw refused(SESSION_MESSAGES.emailNotConfirmed, 'email-not-confirmed')
    const account = user.memberships[0]?.account
    if (!user.active || !account?.active) throw refused(SESSION_MESSAGES.accountDeactivated, 'account-deactivated')

    const { token, tokenHash } = newToken()
    const session = await this.prisma.session.create({
      data: { userId: user.id, accountId: account.id, refreshTokens: { create: { tokenHash } } },
    })
    return this.issue(session, toSessionUser(user, account), token)
  }

  async refresh(refreshToken: string | undefined): Promise<IssuedSession> {
    if (!refreshToken) throw expired('no-session')
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { session: { include: { user: { include: USER_WITH_ACCOUNT }, account: true } } },
    })
    if (!stored) throw expired('session-expired')
    const { session } = stored
    const now = new Date()

    // A replaced token used again means it leaked: the whole session ends (AC-6)
    if (stored.replacedAt || session.endedAt || isOver(session, now)) {
      await this.end(session.id, now)
      throw expired('session-expired')
    }
    const { user, account } = session
    if (!user.active || !account.active) {
      await this.prisma.session.updateMany({ where: { userId: user.id, endedAt: null }, data: { endedAt: now } })
      throw expired('session-expired')
    }

    const { token, tokenHash } = newToken()
    const rotated = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.refreshToken.updateMany({
        where: { id: stored.id, replacedAt: null },
        data: { replacedAt: now },
      })
      if (claimed.count === 0) return false
      await tx.refreshToken.create({ data: { sessionId: session.id, tokenHash } })
      await tx.session.update({ where: { id: session.id }, data: { lastUsedAt: now } })
      return true
    })
    if (!rotated) {
      await this.end(session.id, now)
      throw expired('session-expired')
    }
    return this.issue(session, toSessionUser(user, account), token)
  }

  async signOut(refreshToken: string | undefined) {
    if (!refreshToken) return
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(refreshToken) } })
    if (stored) await this.end(stored.sessionId, new Date())
  }

  async me(userId: string, accountId: string): Promise<SessionUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    const account = await this.prisma.account.findUnique({ where: { id: accountId } })
    if (!user || !account) throw new UnauthorizedException({ message: SESSION_MESSAGES.signInRequired })
    return toSessionUser(user, account)
  }

  private async issue(
    session: { id: string; userId: string; accountId: string; createdAt: Date },
    user: SessionUser,
    refreshToken: string,
  ): Promise<IssuedSession> {
    const accessToken = await this.jwt.signAsync(
      { sub: session.userId, acc: session.accountId, sid: session.id, typ: ACCESS_TOKEN_TYPE },
      { expiresIn: ACCESS_TOKEN_SECONDS },
    )
    return {
      response: { accessToken, expiresIn: ACCESS_TOKEN_SECONDS, user },
      refreshToken,
      expires: new Date(session.createdAt.getTime() + SESSION_LIMIT_MS),
    }
  }

  private async end(sessionId: string, now: Date) {
    await this.prisma.session.updateMany({ where: { id: sessionId, endedAt: null }, data: { endedAt: now } })
  }
}

function isOver(session: { createdAt: Date; lastUsedAt: Date }, now: Date) {
  return (
    now.getTime() - session.lastUsedAt.getTime() >= IDLE_LIMIT_MS ||
    now.getTime() - session.createdAt.getTime() >= SESSION_LIMIT_MS
  )
}

function toSessionUser(
  user: { id: string; name: string; email: string },
  account: { id: string; name: string },
): SessionUser {
  return { id: user.id, name: user.name, email: user.email, account: { id: account.id, name: account.name } }
}

function refused(message: string, reason: SignInRefusal) {
  return new ForbiddenException({ message, reason })
}

function expired(reason: RefreshRefusal) {
  return new UnauthorizedException({ message: SESSION_MESSAGES.sessionExpired, reason })
}
