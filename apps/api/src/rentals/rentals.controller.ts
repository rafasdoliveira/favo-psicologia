import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common'
import { rentalCancelSchema, rentalChangeSchema, rentalDayQuerySchema, rentalSchema, validate } from '@favo/shared'
import type { ChangeScope, RentalChangeData, RentalData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { RentalPaymentsService } from './rental-payments.service'
import { RentalsService } from './rentals.service'

@Controller('clinic/rentals')
@Needs('subletsRooms')
export class RentalsController {
  constructor(
    private readonly rentals: RentalsService,
    private readonly payments: RentalPaymentsService,
  ) {}

  @Get()
  list(@Auth() auth: AuthContext, @Query(new SchemaValidationPipe((query) => validate(rentalDayQuerySchema, query))) { date }: { date: string }) {
    return this.rentals.list(auth.accountId, date)
  }

  @Post()
  create(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(rentalSchema, body ?? {}))) body: RentalData) {
    return this.rentals.create(auth.accountId, body)
  }

  @Get(':id')
  get(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.rentals.get(auth.accountId, id)
  }

  @Put(':id')
  change(@Auth() auth: AuthContext, @Param('id') id: string, @Body(new SchemaValidationPipe((body) => validate(rentalChangeSchema, body ?? {}))) body: RentalChangeData) {
    return this.rentals.change(auth.accountId, id, body)
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Auth() auth: AuthContext, @Param('id') id: string, @Body(new SchemaValidationPipe((body) => validate(rentalCancelSchema, body ?? {}))) { scope }: { scope: ChangeScope }) {
    return this.rentals.cancel(auth.accountId, id, scope)
  }

  @Put(':id/payment')
  pay(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.payments.pay(auth.accountId, id)
  }

  @Delete(':id/payment')
  undo(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.payments.undo(auth.accountId, id)
  }
}
