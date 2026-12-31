import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common'
import { renterSchema, validate } from '@favo/shared'
import type { RenterData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { RentersService } from './renters.service'

const renterBody = new SchemaValidationPipe((body) => validate(renterSchema, body))

@Controller('clinic/renters')
@Needs('subletsRooms')
export class RentersController {
  constructor(private readonly renters: RentersService) {}

  @Get()
  list(@Auth() auth: AuthContext) {
    return this.renters.list(auth.accountId)
  }

  @Post()
  create(@Auth() auth: AuthContext, @Body(renterBody) body: RenterData) {
    return this.renters.create(auth.accountId, body)
  }

  @Put(':id')
  update(@Auth() auth: AuthContext, @Param('id') id: string, @Body(renterBody) body: RenterData) {
    return this.renters.update(auth.accountId, id, body)
  }
}
