import { Module } from '@nestjs/common'
import { AccountsModule } from '../accounts/accounts.module'
import { BillingController } from './billing.controller'
import { BillingService } from './billing.service'
import { ReceiptFilesService } from './receipt-files.service'
import { ReceiptsController } from './receipts.controller'
import { ReceiptsService } from './receipts.service'

@Module({
  imports: [AccountsModule],
  controllers: [BillingController, ReceiptsController],
  providers: [BillingService, ReceiptsService, ReceiptFilesService],
})
export class BillingModule {}
