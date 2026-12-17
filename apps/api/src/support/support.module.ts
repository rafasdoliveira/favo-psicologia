import { Module } from '@nestjs/common'
import { SupportTicketsController } from './support-tickets.controller'
import { SupportTicketsService } from './support-tickets.service'

/** The tickets sent to the platform, on the side of who opens them (SPEC-013). */
@Module({
  controllers: [SupportTicketsController],
  providers: [SupportTicketsService],
})
export class SupportModule {}
