import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common'
import { roomSchema, validate } from '@favo/shared'
import type { RoomData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { RoomsService } from './rooms.service'

const roomBody = new SchemaValidationPipe((body) => validate(roomSchema, body))

@Controller('clinic/rooms')
@Needs('subletsRooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  list(@Auth() auth: AuthContext) {
    return this.rooms.list(auth.accountId)
  }

  @Post()
  create(@Auth() auth: AuthContext, @Body(roomBody) body: RoomData) {
    return this.rooms.create(auth.accountId, body)
  }

  @Put(':id')
  update(@Auth() auth: AuthContext, @Param('id') id: string, @Body(roomBody) body: RoomData) {
    return this.rooms.update(auth.accountId, id, body)
  }
}
