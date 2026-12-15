import { Body, Controller, Delete, Param, Put } from '@nestjs/common'
import { feeChangeSchema, paymentSchema, validate } from '@favo/shared'
import type { FeeChangeData, PaymentData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { PaymentsService } from './payments.service'

@Controller('appointments/:id')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Put('fee')
  changeFee(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(feeChangeSchema, body ?? {}))) body: FeeChangeData,
  ) {
    return this.payments.changeFee(auth.accountId, id, body)
  }

  @Put('payment')
  pay(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(paymentSchema, body ?? {}))) body: PaymentData,
  ) {
    return this.payments.pay(auth.accountId, id, body.paidOn)
  }

  @Delete('payment')
  undo(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.payments.undo(auth.accountId, id)
  }
}
