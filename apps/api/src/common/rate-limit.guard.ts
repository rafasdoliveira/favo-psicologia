import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, SetMetadata } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { TOO_MANY_ATTEMPTS } from '@favo/shared'
import type { Request } from 'express'
import { RateLimiter } from './rate-limiter.service'

export interface RateLimitOptions {
  /** Routes with the same bucket share the counter of each IP. */
  bucket: string
  limit: number
  windowMs: number
}

const RATE_LIMIT = 'rateLimit'

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT, options)

/** Limits the requests of each IP to the routes marked with `@RateLimit`. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: RateLimiter,
  ) {}

  canActivate(context: ExecutionContext) {
    const options = this.reflector.get<RateLimitOptions | undefined>(RATE_LIMIT, context.getHandler())
    if (!options) return true
    const request = context.switchToHttp().getRequest<Request>()
    const key = `${options.bucket}:${request.ip}`
    if (this.limiter.consume(key, options.limit, options.windowMs)) return true
    throw new HttpException({ message: TOO_MANY_ATTEMPTS }, HttpStatus.TOO_MANY_REQUESTS)
  }
}
