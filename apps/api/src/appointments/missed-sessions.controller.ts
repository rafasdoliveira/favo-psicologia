import { Body, Controller, Delete, Param, Put } from '@nestjs/common'
import { missedSchema, validate } from '@favo/shared'
import type { MissedData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { MissedSessionsService } from './missed-sessions.service'

@Controller('appointments/:id/missed')
export class MissedSessionsController {
  constructor(private readonly missed: MissedSessionsService) {}

  @Put()
  mark(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(missedSchema, body ?? {}))) body: MissedData,
  ) {
    return this.missed.mark(auth, id, body)
  }

  @Delete()
  undo(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.missed.undo(auth, id)
  }
}
