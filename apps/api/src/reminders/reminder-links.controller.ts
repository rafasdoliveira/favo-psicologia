import { Body, Controller, Header, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { reminderAnswerSchema, reminderLinkSchema, validate } from '@favo/shared'
import type { ReminderAnswerData, ReminderLinkData } from '@favo/shared'
import { Public } from '../auth/public.decorator'
import { RateLimit } from '../common/rate-limit.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { RemindersService } from './reminders.service'

/** Guessing a token of 256 bits is hopeless; the limit only keeps an IP from hammering the database. */
const LIMIT = { bucket: 'reminder-links', limit: 60, windowMs: 15 * 60_000 }

/** The links of a reminder, opened without an account. The token goes in the body, so it is in no log of URLs. */
@Controller('reminder-links')
export class ReminderLinksController {
  constructor(private readonly reminders: RemindersService) {}

  @Public()
  @Post('read')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @RateLimit(LIMIT)
  read(@Body(new SchemaValidationPipe((body) => validate(reminderLinkSchema, body))) body: ReminderLinkData) {
    return this.reminders.read(body.token)
  }

  @Public()
  @Post('answer')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @RateLimit(LIMIT)
  answer(@Body(new SchemaValidationPipe((body) => validate(reminderAnswerSchema, body))) body: ReminderAnswerData) {
    return this.reminders.answer(body)
  }

  @Public()
  @Post('stop')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit(LIMIT)
  stop(@Body(new SchemaValidationPipe((body) => validate(reminderLinkSchema, body))) body: ReminderLinkData) {
    return this.reminders.stop(body.token)
  }
}
