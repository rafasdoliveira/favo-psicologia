import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common'
import { appointmentCancelSchema, appointmentChangeSchema, appointmentListQuerySchema, appointmentSchema, validate } from '@favo/shared'
import type { AppointmentCancelData, AppointmentChangeData, AppointmentData, AppointmentListQuery } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { AppointmentsService } from './appointments.service'

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  list(
    @Auth() auth: AuthContext,
    @Query(new SchemaValidationPipe((query) => validate(appointmentListQuerySchema, query))) query: AppointmentListQuery,
  ) {
    return this.appointments.list(auth.accountId, query)
  }

  @Post()
  create(
    @Auth() auth: AuthContext,
    @Body(new SchemaValidationPipe((body) => validate(appointmentSchema, body))) body: AppointmentData,
  ) {
    return this.appointments.create(auth.accountId, body)
  }

  @Get(':id')
  get(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.appointments.get(auth.accountId, id)
  }

  @Put(':id')
  change(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(appointmentChangeSchema, body ?? {}))) body: AppointmentChangeData,
  ) {
    return this.appointments.change(auth.accountId, id, body)
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(appointmentCancelSchema, body ?? {}))) body: AppointmentCancelData,
  ) {
    return this.appointments.cancel(auth.accountId, id, body.scope)
  }
}
