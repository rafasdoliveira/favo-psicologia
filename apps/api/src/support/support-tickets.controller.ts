import { Body, Controller, Get, Header, HttpStatus, Param, Post, Query, Res } from '@nestjs/common'
import { supportReplySchema, supportTicketListQuerySchema, supportTicketSchema, validate } from '@favo/shared'
import type { SupportReplyData, SupportTicketData, SupportTicketListQuery } from '@favo/shared'
import type { Response } from 'express'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { SupportTicketsService } from './support-tickets.service'

/** Not cached: a message may carry what she was asked not to write (SPEC-013, AC-17). */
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

  @Post(':id/replies')
  @Header('Cache-Control', 'no-store')
  reply(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(supportReplySchema, body ?? {}))) body: SupportReplyData,
  ) {
    return this.tickets.reply(auth, id, body)
  }
}
