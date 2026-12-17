import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common'
import { platformTicketListQuerySchema, supportReplySchema, ticketCloseSchema, validate } from '@favo/shared'
import type { PlatformTicketListQuery, SupportReplyData, TicketCloseInput } from '@favo/shared'
import { For } from '../auth/audience.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { TicketsService } from './tickets.service'

/** Not cached: a message may carry what the psychologist was asked not to write (SPEC-015, AC-15). */
@For('platform-admin')
@Controller('platform-admin/tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query(new SchemaValidationPipe((query) => validate(platformTicketListQuerySchema, query))) query: PlatformTicketListQuery) {
    return this.tickets.list(query)
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string) {
    return this.tickets.get(id)
  }

  @Post(':id/answers')
  @Header('Cache-Control', 'no-store')
  answer(@Param('id') id: string, @Body(new SchemaValidationPipe((body) => validate(supportReplySchema, body ?? {}))) body: SupportReplyData) {
    return this.tickets.answer(id, body)
  }

  /** 200 also when it was already closed (AC-10). */
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  close(@Param('id') id: string, @Body(new SchemaValidationPipe((body) => validate(ticketCloseSchema, body ?? {}))) body: TicketCloseInput) {
    return this.tickets.close(id, body)
  }
}
