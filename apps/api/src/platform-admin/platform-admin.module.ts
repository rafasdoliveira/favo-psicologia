import { Module } from '@nestjs/common'
import { AccountsController } from './accounts.controller'
import { AccountsService } from './accounts.service'
import { TicketsController } from './tickets.controller'
import { TicketsService } from './tickets.service'

/** Only for the platform admin, and without patient or clinical data (ADR-023). */
@Module({ controllers: [AccountsController, TicketsController], providers: [AccountsService, TicketsService] })
export class PlatformAdminModule {}
