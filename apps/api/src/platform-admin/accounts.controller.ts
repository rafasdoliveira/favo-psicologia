import { Body, Controller, Get, Header, Param, Put, Query } from '@nestjs/common'
import { accountActiveSchema, accountListQuerySchema, validate } from '@favo/shared'
import type { AccountActiveInput, AccountListQuery } from '@favo/shared'
import { Auth, type SessionContext } from '../auth/access-token.guard'
import { For } from '../auth/audience.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { AccountsService } from './accounts.service'

@For('platform-admin')
@Controller('platform-admin/accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query(new SchemaValidationPipe((query) => validate(accountListQuerySchema, query))) query: AccountListQuery) {
    return this.accounts.list(query)
  }

  @Put(':id/active')
  @Header('Cache-Control', 'no-store')
  setActive(
    @Auth() auth: SessionContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(accountActiveSchema, body ?? {}))) { active }: AccountActiveInput,
  ) {
    return this.accounts.setActive(auth.userId, id, active)
  }
}
