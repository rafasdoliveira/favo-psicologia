import { Body, Controller, Header, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { inviteTokenSchema, validate } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { RateLimit } from '../common/rate-limit.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { RentalInvitesService } from './rental-invites.service'

/** Guessing a token of 256 bits is hopeless; the limit only keeps an IP from hammering the database. */
const LIMIT = { bucket: 'rental-invites', limit: 60, windowMs: 15 * 60_000 }
const tokenBody = new SchemaValidationPipe((body) => validate(inviteTokenSchema, body ?? {}))

/** The link of an invitation (SPEC-035, AC-29, AC-30). The token goes in the body, so it is in no log of URLs. */
@Controller('rental-invites')
export class RentalInvitesController {
  constructor(private readonly invites: RentalInvitesService) {}

  @Post('read')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @RateLimit(LIMIT)
  read(@Auth() auth: AuthContext, @Body(tokenBody) { token }: { token: string }) {
    return this.invites.read(auth.accountId, token)
  }

  @Post('accept')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit(LIMIT)
  accept(@Auth() auth: AuthContext, @Body(tokenBody) { token }: { token: string }) {
    return this.invites.accept(auth.accountId, token)
  }
}
