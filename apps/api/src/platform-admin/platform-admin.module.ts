import { Module } from '@nestjs/common'
import { AccountsController } from './accounts.controller'
import { AccountsService } from './accounts.service'
import { TicketsController } from './tickets.controller'
import { TicketsService } from './tickets.service'
import { UsageController } from './usage.controller'
import { UsageService } from './usage.service'

/** Only for the platform admin, and without patient or clinical data (ADR-023). */
@Module({
  controllers: [AccountsController, TicketsController, UsageController],
  providers: [AccountsService, TicketsService, UsageService],
})
export class PlatformAdminModule {}
