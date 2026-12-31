import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common'
import { pageQuerySchema, roomRequestSchema, roomSearchQuerySchema, validate } from '@favo/shared'
import type { PageQuery, RoomRequestData, RoomSearchQuery } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { MyRentalsService } from './my-rentals.service'
import { RoomRequestsService } from './room-requests.service'
import { RoomSearchService } from './room-search.service'

/** Who sees patients finds a room and follows the own rentals (SPEC-035). */
@Controller()
export class RoomSearchController {
  constructor(
    private readonly search: RoomSearchService,
    private readonly requests: RoomRequestsService,
    private readonly mine: MyRentalsService,
  ) {}

  @Get('rooms/places')
  places(@Auth() auth: AuthContext) {
    return this.search.places(auth.accountId)
  }

  @Get('rooms')
  find(@Auth() auth: AuthContext, @Query(new SchemaValidationPipe((query) => validate(roomSearchQuerySchema, query))) query: RoomSearchQuery) {
    return this.search.search(auth.accountId, query)
  }

  @Get('rooms/:id')
  room(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.search.room(auth.accountId, id)
  }

  @Post('rooms/:id/requests')
  send(@Auth() auth: AuthContext, @Param('id') id: string, @Body(new SchemaValidationPipe((body) => validate(roomRequestSchema, body ?? {}))) body: RoomRequestData) {
    return this.requests.send(auth, id, body)
  }

  @Get('my-rentals')
  rentals(@Auth() auth: AuthContext, @Query(new SchemaValidationPipe((query) => validate(pageQuerySchema, query))) query: PageQuery) {
    return this.mine.list(auth.accountId, query)
  }
}
