import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Query, Res } from '@nestjs/common'
import { supportReplySchema, supportTicketListQuerySchema, supportTicketSchema, ticketCloseSchema, validate } from '@favo/shared'
import type { SupportReplyData, SupportTicketData, SupportTicketListQuery, TicketCloseInput } from '@favo/shared'
import type { Response } from 'express'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { SupportTicketsService } from './support-tickets.service'

/** Not cached: a message may carry what she was asked not to write (SPEC-013, AC-17). */
@Needs('any')
@Controller('support-tickets')
export class SupportTicketsController {
  constructor(private readonly tickets: SupportTicketsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Auth() auth: AuthContext,
    @Query(new SchemaValidationPipe((query) => validate(supportTicketListQuerySchema, query))) query: SupportTicketListQuery,
  ) {
    return this.tickets.list(auth, query)
  }

  /** 201, or 200 when this very ticket was already stored (AC-4). */
  @Post()
  @Header('Cache-Control', 'no-store')
  async open(
    @Auth() auth: AuthContext,
    @Body(new SchemaValidationPipe((body) => validate(supportTicketSchema, body ?? {}))) body: SupportTicketData,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { ticket, created } = await this.tickets.open(auth, body)
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK)
    return ticket
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  get(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.tickets.get(auth, id)
  }

  /** 201, or 200 when this very message was already stored (SPEC-024, AC-13). */
  @Post(':id/replies')
  @Header('Cache-Control', 'no-store')
  async reply(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(supportReplySchema, body ?? {}))) body: SupportReplyData,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { ticket, created } = await this.tickets.reply(auth, id, body)
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK)
    return ticket
  }

  /** 200 also when it was already closed (SPEC-024, AC-15). */
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  close(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(ticketCloseSchema, body ?? {}))) body: TicketCloseInput,
  ) {
    return this.tickets.close(auth, id, body)
  }
}
