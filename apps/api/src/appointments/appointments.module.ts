import { Module } from '@nestjs/common'
import { AppointmentsController } from './appointments.controller'
import { AppointmentsService } from './appointments.service'
import { PaymentsController } from './payments.controller'
import { PaymentsService } from './payments.service'

@Module({ controllers: [AppointmentsController, PaymentsController], providers: [AppointmentsService, PaymentsService] })
export class AppointmentsModule {}
