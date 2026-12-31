import { Module } from '@nestjs/common'
import { AppointmentsModule } from '../appointments/appointments.module'
import { ReminderLinksController } from './reminder-links.controller'
import { ReminderSender } from './reminder-sender.service'
import { RemindersController } from './reminders.controller'
import { RemindersService } from './reminders.service'

@Module({
  imports: [AppointmentsModule],
  controllers: [RemindersController, ReminderLinksController],
  providers: [RemindersService, ReminderSender],
})
export class RemindersModule {}
