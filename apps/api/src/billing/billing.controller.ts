import { Controller, Get, Query } from '@nestjs/common'
import { billingListQuerySchema, billingSummaryQuerySchema, validate } from '@favo/shared'
import type { BillingListQuery, BillingSummaryQuery } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { BillingService } from './billing.service'

@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('summary')
  summary(
    @Auth() auth: AuthContext,
    @Query(new SchemaValidationPipe((query) => validate(billingSummaryQuerySchema, query))) query: BillingSummaryQuery,
  ) {
    return this.billing.summary(auth.accountId, query)
  }

  @Get('appointments')
  list(
    @Auth() auth: AuthContext,
    @Query(new SchemaValidationPipe((query) => validate(billingListQuerySchema, query))) query: BillingListQuery,
  ) {
    return this.billing.list(auth.accountId, query)
  }
}
