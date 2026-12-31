import { Body, Controller, Get, Put } from '@nestjs/common'
import { placeSchema, validate } from '@favo/shared'
import type { Place } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { PlacesService } from './places.service'

@Controller('clinic/place')
@Needs('subletsRooms')
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  @Get()
  get(@Auth() auth: AuthContext) {
    return this.places.get(auth.accountId)
  }

  @Put()
  save(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(placeSchema, body))) body: Place) {
    return this.places.save(auth.accountId, body)
  }
}
