import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import type { HealthResponse } from '@favo/shared'
import { PrismaService } from '../prisma/prisma.service'

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name)

  constructor(private readonly prisma: PrismaService) {}

  async check(): Promise<HealthResponse> {
    try {
      await this.prisma.$queryRaw`SELECT 1`
    } catch (error) {
      // Only the error class: driver messages can carry the database host and user
      this.logger.error(`Database unreachable (${error instanceof Error ? error.name : 'unknown error'})`)
      const down: HealthResponse = { status: 'error', database: 'down' }
      throw new ServiceUnavailableException(down)
    }
    return { status: 'ok', database: 'up' }
  }
}
