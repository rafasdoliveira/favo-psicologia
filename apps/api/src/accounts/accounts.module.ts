import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { MyAccountController } from './my-account.controller'
import { MyAccountService } from './my-account.service'

@Module({ imports: [AuthModule], controllers: [MyAccountController], providers: [MyAccountService] })
export class AccountsModule {}
