import { ForbiddenException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { SESSION_MESSAGES } from '@favo/shared'
import type { AccountFeature, AccountFeatures, RefreshRefusal, SessionResponse, SessionUser, SignInRefusal } from '@favo/shared'
import { hash, verify } from '@node-rs/argon2'
import type { Account } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { lockUser } from './password-reset.service'
import { SignInAttempts } from './sign-in-attempts'
import { hashToken, newToken } from './tokens'

export const ACCESS_TOKEN_SECONDS = 15 * 60
// The JWT secret may sign other tokens later (e.g. password reset): the guard accepts only this type
export const ACCESS_TOKEN_TYPE = 'access'
export const IDLE_LIMIT_MS = 12 * 60 * 60 * 1000
export const SESSION_LIMIT_MS = 30 * 24 * 60 * 60 * 1000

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
  // Verified when the e-mail has no user, or an admin without a password yet, so that answer takes as long as a wrong password (AC-10)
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
    // Without a password of their own nothing matches, not even the reference one, which is in the code
    if (!user?.passwordHash || !matches) {
      this.attempts.fail(ticket)
      throw wrongCredentials()
    }
    this.attempts.succeed(ticket)

    if (!user.emailConfirmedAt) throw refused(SESSION_MESSAGES.emailNotConfirmed, 'email-not-confirmed')
    const account = accountOf(user)
    if (!isActive(user, account)) throw refused(SESSION_MESSAGES.accountDeactivated, 'account-deactivated')

    const { token, tokenHash } = newToken()
    const session = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, user.id)
      // A password changed since it was checked has just ended the sessions: this one would escape (SPEC-018, AC-11)
      const { passwordHash } = await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } })
      if (passwordHash !== user.passwordHash) throw wrongCredentials()
      return tx.session.create({ data: { userId: user.id, accountId: account?.id, refreshTokens: { create: { tokenHash } } } })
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
    if (!isActive(user, account)) {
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

  async me(userId: string, accountId: string | null): Promise<SessionUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    const account = accountId ? await this.prisma.account.findUnique({ where: { id: accountId } }) : null
    if (!user || user.platformAdmin !== (account === null)) throw new UnauthorizedException({ message: SESSION_MESSAGES.signInRequired })
    return toSessionUser(user, account)
  }

  /** Read each time, so an access taken away in the database ends at once (SPEC-014, AC-4). */
  async isPlatformAdmin(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { active: true, platformAdmin: true } })
    return Boolean(user?.active && user.platformAdmin)
  }

  async hasFeature(accountId: string, feature: AccountFeature) {
    const account = await this.prisma.account.findUnique({ where: { id: accountId }, select: { seesPatients: true, subletsRooms: true } })
    return Boolean(account?.[feature])
  }

  private async issue(
    session: { id: string; userId: string; accountId: string | null; createdAt: Date },
    user: SessionUser,
    refreshToken: string,
  ): Promise<IssuedSession> {
    const accessToken = await this.jwt.signAsync(
      { sub: session.userId, ...(session.accountId ? { acc: session.accountId } : {}), sid: session.id, typ: ACCESS_TOKEN_TYPE },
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

/** A platform admin has none, even if the database gives one by mistake (SPEC-014, AC-12). */
function accountOf(user: { platformAdmin: boolean; memberships: { account: Account }[] }) {
  return user.platformAdmin ? null : (user.memberships[0]?.account ?? null)
}

/** A session without an account is only of a platform admin, and one with an account never is. */
function isActive(user: { active: boolean; platformAdmin: boolean }, account: { active: boolean } | null) {
  return user.active && (user.platformAdmin ? account === null : Boolean(account?.active))
}

/** Only the two, so nothing else of the account goes along. */
export function featuresOf({ seesPatients, subletsRooms }: AccountFeatures): AccountFeatures {
  return { seesPatients, subletsRooms }
}

function toSessionUser(
  user: { id: string; name: string; email: string; platformAdmin: boolean },
  account: ({ id: string; name: string } & AccountFeatures) | null,
): SessionUser {
  const { id, name, email, platformAdmin } = user
  return { id, name, email, platformAdmin, account: account && { id: account.id, name: account.name, features: featuresOf(account) } }
}

function refused(message: string, reason: SignInRefusal) {
  return new ForbiddenException({ message, reason })
}

function expired(reason: RefreshRefusal) {
  return new UnauthorizedException({ message: SESSION_MESSAGES.sessionExpired, reason })
}

function wrongCredentials() {
  return new UnauthorizedException({ message: SESSION_MESSAGES.wrongCredentials })
}
