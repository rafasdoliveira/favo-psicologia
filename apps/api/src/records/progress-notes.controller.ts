import { Body, Controller, Get, Header, HttpStatus, Param, Post, Query, Res } from '@nestjs/common'
import { progressNoteListQuerySchema, progressNoteSchema, validate } from '@favo/shared'
import type { ProgressNoteData, ProgressNoteListQuery } from '@favo/shared'
import type { Response } from 'express'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { ProgressNotesService } from './progress-notes.service'

/** Clinical content: no browser or proxy keeps a copy of it (SPEC-011, AC-23). */
@Controller('patients/:id/progress-notes')
export class ProgressNotesController {
  constructor(private readonly notes: ProgressNotesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Query(new SchemaValidationPipe((query) => validate(progressNoteListQuerySchema, query))) query: ProgressNoteListQuery,
  ) {
    return this.notes.list(auth, id, query)
  }

  /** 201, or 200 when this very note was already stored (AC-11). */
  @Post()
  @Header('Cache-Control', 'no-store')
  async write(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(progressNoteSchema, body ?? {}))) body: ProgressNoteData,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { note, created } = await this.notes.write(auth, id, body)
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK)
    return note
  }

  @Get('appointments')
  @Header('Cache-Control', 'no-store')
  linkableAppointments(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.notes.linkableAppointments(auth, id)
  }
}
