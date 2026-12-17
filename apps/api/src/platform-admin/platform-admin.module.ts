import { Module } from '@nestjs/common'
import { AccountsController } from './accounts.controller'
import { AccountsService } from './accounts.service'

/** Only for the platform admin, and without patient or clinical data (ADR-023). */
@Module({ controllers: [AccountsController], providers: [AccountsService] })
export class PlatformAdminModule {}
