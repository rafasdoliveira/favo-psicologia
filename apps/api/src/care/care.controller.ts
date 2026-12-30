import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Res } from '@nestjs/common'
import { closingSchema, contractSchema, goalsSchema, referralSchema, validate } from '@favo/shared'
import type { ClosingData, ContractData, GoalsData, ReferralData } from '@favo/shared'
import type { Response } from 'express'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { CareService } from './care.service'

/** Clinical content: no browser or proxy keeps a copy of it. */
@Controller('patients/:id/care')
export class CareController {
  constructor(private readonly care: CareService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.care.get(auth, id)
  }

  @Post('contracts')
  @Header('Cache-Control', 'no-store')
  saveContract(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(contractSchema, body ?? {}))) body: ContractData,
  ) {
    return this.care.saveContract(auth, id, body)
  }

  @Post('goals')
  @Header('Cache-Control', 'no-store')
  saveGoals(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(goalsSchema, body ?? {}))) body: GoalsData,
  ) {
    return this.care.saveGoals(auth, id, body)
  }

  /** 201, or 200 when this very referral was already stored (AC-16). */
  @Post('referrals')
  @Header('Cache-Control', 'no-store')
  async refer(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(referralSchema, body ?? {}))) body: ReferralData,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { referral, created } = await this.care.refer(auth, id, body)
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK)
    return referral
  }

  @Post('closing')
  @Header('Cache-Control', 'no-store')
  close(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(closingSchema, body ?? {}))) body: ClosingData,
  ) {
    return this.care.close(auth, id, body)
  }

  @Post('resumption')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  resume(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.care.resume(auth, id)
  }
}
