import { Module } from '@nestjs/common'
import { CareModule } from '../care/care.module'
import { AnamnesesController } from './anamneses.controller'
import { AnamnesesService } from './anamneses.service'
import { ProgressNotesController } from './progress-notes.controller'
import { ProgressNotesService } from './progress-notes.service'

/** The clinical record: the anamnesis (SPEC-009) and the progress notes (SPEC-011). */
@Module({
  imports: [CareModule],
  controllers: [AnamnesesController, ProgressNotesController],
  providers: [AnamnesesService, ProgressNotesService],
})
export class RecordsModule {}
