import { Body, Controller, Get, Put } from '@nestjs/common'
import { fiscalDataSchema, validate } from '@favo/shared'
import type { FiscalDataUpdate } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { FiscalDataService } from './fiscal-data.service'

@Controller('account/fiscal-data')
export class FiscalDataController {
  constructor(private readonly fiscalData: FiscalDataService) {}

  @Get()
  get(@Auth() auth: AuthContext) {
    return this.fiscalData.get(auth.userId)
  }

  @Put()
  save(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(fiscalDataSchema, body))) body: FiscalDataUpdate) {
    return this.fiscalData.save(auth.userId, body)
  }
}
