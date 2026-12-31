import { Module } from '@nestjs/common'
import { CareController } from './care.controller'
import { CareService } from './care.service'
import { RecordAccessService } from './record-access.service'

/** The care of a patient, from the contract to the closing (SPEC-025). */
@Module({
  controllers: [CareController],
  providers: [CareService, RecordAccessService],
  exports: [CareService, RecordAccessService],
})
export class CareModule {}
