import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { FiscalDataController } from './fiscal-data.controller'
import { FiscalDataService } from './fiscal-data.service'
import { MyAccountController } from './my-account.controller'
import { MyAccountService } from './my-account.service'

@Module({
  imports: [AuthModule],
  controllers: [MyAccountController, FiscalDataController],
  providers: [MyAccountService, FiscalDataService],
  exports: [FiscalDataService],
})
export class AccountsModule {}
