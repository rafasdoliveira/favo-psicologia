import { Module } from '@nestjs/common'
import { AnamnesesController } from './anamneses.controller'
import { AnamnesesService } from './anamneses.service'
import { ProgressNotesController } from './progress-notes.controller'
import { ProgressNotesService } from './progress-notes.service'

/** The clinical record: the anamnesis (SPEC-009) and the progress notes (SPEC-011). */
@Module({
  controllers: [AnamnesesController, ProgressNotesController],
  providers: [AnamnesesService, ProgressNotesService],
})
export class RecordsModule {}
