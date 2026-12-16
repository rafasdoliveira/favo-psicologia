import { Module } from '@nestjs/common'
import { AnamnesesController } from './anamneses.controller'
import { AnamnesesService } from './anamneses.service'

/** The clinical record: the anamnesis (SPEC-009) and, with US-006, the progress notes. */
@Module({ controllers: [AnamnesesController], providers: [AnamnesesService] })
export class RecordsModule {}
