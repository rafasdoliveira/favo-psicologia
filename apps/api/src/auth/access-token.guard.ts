import { CanActivate, createParamDecorator, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { SESSION_MESSAGES } from '@favo/shared'
import type { Request } from 'express'
import { AUDIENCE, type Audience } from './audience.decorator'
import { IS_PUBLIC } from './public.decorator'
import { ACCESS_TOKEN_TYPE, SessionService } from './session.service'

/** Who is calling, from the access token: the API never takes these ids from the request body (AGENTS.md). */
export interface AuthContext {
  userId: string
  accountId: string
  sessionId: string
}

/** The same on the routes for who may have no account: `@For('platform-admin')` and `@For('everyone')`. */
export type SessionContext = Omit<AuthContext, 'accountId'> & { accountId: string | null }

interface AccessTokenPayload {
  sub: string
  /** Absent from the token of a platform admin. */
  acc?: string
  sid: string
  typ?: string
}

type AuthenticatedRequest = Request & { auth?: SessionContext }

/**
 * Requires a valid access token on every route not marked `@Public()`, of who the route is for (`@For()`). For an
 * account it does not read the database, so a token issued before a deactivation works until it expires, at most
 * 15 minutes (SPEC-002, AC-14); a platform admin, who reaches every account, is checked each time (SPEC-014, AC-4).
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])
    if (isPublic) return true
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>()
    const [scheme, token] = (request.headers.authorization ?? '').split(' ')
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException({ message: SESSION_MESSAGES.signInRequired })
    const auth = await this.read(token)
    const audience = this.reflector.getAllAndOverride<Audience | undefined>(AUDIENCE, [context.getHandler(), context.getClass()]) ?? 'account'
    if (audience !== 'everyone' && (audience === 'account') !== (auth.accountId !== null)) {
      throw new ForbiddenException({ message: SESSION_MESSAGES.noAccess })
    }
    if (audience === 'platform-admin' && !(await this.sessions.isPlatformAdmin(auth.userId))) {
      throw new UnauthorizedException({ message: SESSION_MESSAGES.signInRequired })
    }
    request.auth = auth
    return true
  }

  private async read(token: string): Promise<SessionContext> {
    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token)
      if (payload.typ !== ACCESS_TOKEN_TYPE) throw new Error('Not an access token')
      return { userId: payload.sub, accountId: payload.acc ?? null, sessionId: payload.sid }
    } catch {
      throw new UnauthorizedException({ message: SESSION_MESSAGES.signInRequired })
    }
  }
}

export const Auth = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const auth = context.switchToHttp().getRequest<AuthenticatedRequest>().auth
  if (!auth) throw new UnauthorizedException({ message: SESSION_MESSAGES.signInRequired })
  return auth
})
