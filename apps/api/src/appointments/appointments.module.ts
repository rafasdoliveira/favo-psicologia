import { Module } from '@nestjs/common'
import { AppointmentsController } from './appointments.controller'
import { AppointmentsService } from './appointments.service'
import { MissedSessionsController } from './missed-sessions.controller'
import { MissedSessionsService } from './missed-sessions.service'
import { PaymentsController } from './payments.controller'
import { PaymentsService } from './payments.service'
import { ScheduleBlocksController } from './schedule-blocks.controller'
import { ScheduleBlocksService } from './schedule-blocks.service'
import { ScheduleSettingsController } from './schedule-settings.controller'
import { ScheduleSettingsService } from './schedule-settings.service'

@Module({
  controllers: [AppointmentsController, PaymentsController, MissedSessionsController, ScheduleBlocksController, ScheduleSettingsController],
  providers: [AppointmentsService, PaymentsService, MissedSessionsService, ScheduleBlocksService, ScheduleSettingsService],
  exports: [ScheduleSettingsService],
})
export class AppointmentsModule {}
