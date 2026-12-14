import { CanActivate, createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { SESSION_MESSAGES } from '@favo/shared'
import type { Request } from 'express'
import { IS_PUBLIC } from './public.decorator'
import { ACCESS_TOKEN_TYPE } from './session.service'

/** Who is calling, from the access token: the API never takes these ids from the request body (AGENTS.md). */
export interface AuthContext {
  userId: string
  accountId: string
  sessionId: string
}

interface AccessTokenPayload {
  sub: string
  acc: string
  sid: string
  typ?: string
}

type AuthenticatedRequest = Request & { auth?: AuthContext }

/**
 * Requires a valid access token on every route not marked `@Public()`. It does not read the database, so a
 * token issued before a deactivation works until it expires, at most 15 minutes (SPEC-002, AC-14).
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])
    if (isPublic) return true
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>()
    const [scheme, token] = (request.headers.authorization ?? '').split(' ')
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException({ message: SESSION_MESSAGES.signInRequired })
    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token)
      if (payload.typ !== ACCESS_TOKEN_TYPE) throw new Error('Not an access token')
      request.auth = { userId: payload.sub, accountId: payload.acc, sessionId: payload.sid }
      return true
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
