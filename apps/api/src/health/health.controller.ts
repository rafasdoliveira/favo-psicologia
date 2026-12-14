import { Controller, Get } from '@nestjs/common'
import type { HealthResponse } from '@favo/shared'
import { Public } from '../auth/public.decorator'
import { HealthService } from './health.service'

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  check(): Promise<HealthResponse> {
    return this.health.check()
  }
}
