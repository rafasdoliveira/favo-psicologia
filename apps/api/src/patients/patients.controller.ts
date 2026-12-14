import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common'
import { patientListQuerySchema, patientSchema, patientStatusSchema, validate } from '@favo/shared'
import type { PatientData, PatientListQuery } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { PatientsService } from './patients.service'

const patientBody = new SchemaValidationPipe((body) => validate(patientSchema, body))

@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  list(
    @Auth() auth: AuthContext,
    @Query(new SchemaValidationPipe((query) => validate(patientListQuerySchema, query))) query: PatientListQuery,
  ) {
    return this.patients.list(auth.accountId, query)
  }

  @Post()
  create(@Auth() auth: AuthContext, @Body(patientBody) body: PatientData) {
    return this.patients.create(auth.accountId, body)
  }

  @Get(':id')
  get(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.patients.get(auth.accountId, id)
  }

  @Put(':id')
  update(@Auth() auth: AuthContext, @Param('id') id: string, @Body(patientBody) body: PatientData) {
    return this.patients.update(auth.accountId, id, body)
  }

  @Patch(':id/status')
  setStatus(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(patientStatusSchema, body))) body: { active: boolean },
  ) {
    return this.patients.setActive(auth.accountId, id, body.active)
  }
}
