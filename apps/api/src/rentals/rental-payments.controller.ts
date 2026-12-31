import { Controller, Get, Query } from '@nestjs/common'
import { rentalMonthQuerySchema, validate } from '@favo/shared'
import type { RentalMonthQuery } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { RentalPaymentsService } from './rental-payments.service'

@Controller('clinic/payments')
@Needs('subletsRooms')
export class RentalPaymentsController {
  constructor(private readonly payments: RentalPaymentsService) {}

  @Get()
  month(@Auth() auth: AuthContext, @Query(new SchemaValidationPipe((query) => validate(rentalMonthQuerySchema, query))) query: RentalMonthQuery) {
    return this.payments.month(auth.accountId, query)
  }
}
