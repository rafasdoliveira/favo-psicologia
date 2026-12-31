import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { declinedSeenSchema, validate } from '@favo/shared'
import type { DeclinedSeenData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { RemindersService } from './reminders.service'

@Controller('reminders')
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  @Get('declined')
  declined(@Auth() auth: AuthContext) {
    return this.reminders.declined(auth.accountId)
  }

  @Post('declined/seen')
  @HttpCode(HttpStatus.NO_CONTENT)
  markSeen(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(declinedSeenSchema, body))) body: DeclinedSeenData) {
    return this.reminders.markSeen(auth.accountId, body.ids)
  }
}
