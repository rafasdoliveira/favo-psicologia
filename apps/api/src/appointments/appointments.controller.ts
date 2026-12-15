import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common'
import { appointmentListQuerySchema, appointmentSchema, validate } from '@favo/shared'
import type { AppointmentData, AppointmentListQuery } from '@favo/shared'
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
}
