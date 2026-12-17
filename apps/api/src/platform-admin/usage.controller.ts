import { Controller, Get, Header } from '@nestjs/common'
import { For } from '../auth/audience.decorator'
import { UsageService } from './usage.service'

@For('platform-admin')
@Controller('platform-admin/usage')
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  numbers() {
    return this.usage.numbers()
  }
}
