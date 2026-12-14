import { Controller, Get, ServiceUnavailableException } from '@nestjs/common'
import type { HealthResponse } from '@favo/shared'
import { PrismaService } from '../prisma/prisma.service'

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<HealthResponse> {
    try {
      await this.prisma.$queryRaw`SELECT 1`
    } catch {
      const down: HealthResponse = { status: 'error', database: 'down' }
      throw new ServiceUnavailableException(down)
    }
    return { status: 'ok', database: 'up' }
  }
}
