import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common'
import { pageQuerySchema, requestAcceptSchema, validate } from '@favo/shared'
import type { PageQuery, RequestAcceptData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { RoomRequestsService } from './room-requests.service'

/** Who sublets answers the requests received (SPEC-035, AC-18 to AC-24). */
@Controller('clinic/requests')
@Needs('subletsRooms')
export class RoomRequestsController {
  constructor(private readonly requests: RoomRequestsService) {}

  @Get()
  list(@Auth() auth: AuthContext, @Query(new SchemaValidationPipe((query) => validate(pageQuerySchema, query))) query: PageQuery) {
    return this.requests.received(auth.accountId, query)
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  accept(@Auth() auth: AuthContext, @Param('id') id: string, @Body(new SchemaValidationPipe((body) => validate(requestAcceptSchema, body ?? {}))) body: RequestAcceptData) {
    return this.requests.accept(auth.accountId, id, body)
  }

  @Post(':id/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  decline(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.requests.decline(auth.accountId, id)
  }
}
