import { Module } from '@nestjs/common'
import { AppointmentsController } from './appointments.controller'
import { AppointmentsService } from './appointments.service'
import { MissedSessionsController } from './missed-sessions.controller'
import { MissedSessionsService } from './missed-sessions.service'
import { PaymentsController } from './payments.controller'
import { PaymentsService } from './payments.service'

@Module({
  controllers: [AppointmentsController, PaymentsController, MissedSessionsController],
  providers: [AppointmentsService, PaymentsService, MissedSessionsService],
})
export class AppointmentsModule {}
