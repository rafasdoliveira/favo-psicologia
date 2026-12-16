import { Body, Controller, Get, Header, Param, Put } from '@nestjs/common'
import { anamnesisSaveSchema, validate } from '@favo/shared'
import type { AnamnesisSaveData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { AnamnesesService } from './anamneses.service'

/** Clinical content: no browser or proxy keeps a copy of the answers (SPEC-009, AC-21). */
@Controller('patients/:id/anamnesis')
export class AnamnesesController {
  constructor(private readonly anamneses: AnamnesesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.anamneses.get(auth, id)
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  save(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(anamnesisSaveSchema, body ?? {}))) body: AnamnesisSaveData,
  ) {
    return this.anamneses.save(auth, id, body)
  }
}
