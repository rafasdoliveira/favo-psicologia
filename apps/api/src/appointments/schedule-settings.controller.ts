import { Body, Controller, Get, Put } from '@nestjs/common'
import { scheduleSettingsSchema, validate } from '@favo/shared'
import type { ScheduleSettingsData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { ScheduleSettingsService } from './schedule-settings.service'

@Controller('schedule-settings')
export class ScheduleSettingsController {
  constructor(private readonly settings: ScheduleSettingsService) {}

  @Get()
  get(@Auth() auth: AuthContext) {
    return this.settings.get(auth.accountId)
  }

  @Put()
  save(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(scheduleSettingsSchema, body))) body: ScheduleSettingsData) {
    return this.settings.save(auth.accountId, body)
  }
}
