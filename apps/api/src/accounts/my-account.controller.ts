import { Body, Controller, Get, HttpCode, HttpStatus, Put } from '@nestjs/common'
import { accountUpdateSchema, passwordChangeSchema, validate } from '@favo/shared'
import type { AccountUpdate, PasswordChange } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { PasswordChangeService } from '../auth/password-change.service'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { MyAccountService } from './my-account.service'

@Controller('account')
export class MyAccountController {
  constructor(
    private readonly myAccount: MyAccountService,
    private readonly passwords: PasswordChangeService,
  ) {}

  @Get()
  get(@Auth() auth: AuthContext) {
    return this.myAccount.get(auth)
  }

  @Put()
  update(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(accountUpdateSchema, body))) body: AccountUpdate) {
    return this.myAccount.update(auth, body)
  }

  @Put('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  changePassword(
    @Auth() auth: AuthContext,
    @Body(new SchemaValidationPipe((body) => validate(passwordChangeSchema, body))) body: PasswordChange,
  ) {
    return this.passwords.change(auth, body)
  }
}
