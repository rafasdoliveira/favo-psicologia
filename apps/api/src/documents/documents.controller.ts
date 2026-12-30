import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Put, Res } from '@nestjs/common'
import { deliverySchema, documentCreateSchema, documentIssueSchema, documentSaveSchema, recordCopySchema, validate } from '@favo/shared'
import type { DeliveryData, DocumentCreateData, DocumentIssueData, DocumentSaveData, RecordCopyData } from '@favo/shared'
import type { Response } from 'express'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { DocumentDefaultsService } from './document-defaults.service'
import { DocumentsService } from './documents.service'
import { RecordCopyService } from './record-copy.service'

/** Clinical content: no browser or proxy keeps a copy of it. */
@Controller('patients/:id/documents')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly defaults: DocumentDefaultsService,
    private readonly copies: RecordCopyService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.documents.list(auth, id)
  }

  /** Before the route of one document, which would take it as an id. */
  @Get('defaults')
  @Header('Cache-Control', 'no-store')
  getDefaults(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.defaults.get(auth, id)
  }

  /** 201, or 200 when this very draft was already stored (AC-13). */
  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(documentCreateSchema, body ?? {}))) body: DocumentCreateData,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { document, created } = await this.documents.create(auth, id, body)
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK)
    return document
  }

  /** The whole record to hand over (SPEC-027); 200 when this very copy was already made (AC-9). */
  @Post('record')
  @Header('Cache-Control', 'no-store')
  async prepareRecord(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe((body) => validate(recordCopySchema, body ?? {}))) body: RecordCopyData,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { document, created } = await this.copies.prepare(auth, id, body)
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK)
    return document
  }

  @Get(':documentId')
  @Header('Cache-Control', 'no-store')
  get(@Auth() auth: AuthContext, @Param('id') id: string, @Param('documentId') documentId: string) {
    return this.documents.get(auth, id, documentId)
  }

  @Put(':documentId')
  @Header('Cache-Control', 'no-store')
  save(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @Body(new SchemaValidationPipe((body) => validate(documentSaveSchema, body ?? {}))) body: DocumentSaveData,
  ) {
    return this.documents.save(auth, id, documentId, body)
  }

  @Post(':documentId/issue')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  issue(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @Body(new SchemaValidationPipe((body) => validate(documentIssueSchema, body ?? {}))) body: DocumentIssueData,
  ) {
    return this.documents.issue(auth, id, documentId, body)
  }

  @Post(':documentId/delivery')
  @Header('Cache-Control', 'no-store')
  deliver(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @Body(new SchemaValidationPipe((body) => validate(deliverySchema, body ?? {}))) body: DeliveryData,
  ) {
    return this.documents.deliver(auth, id, documentId, body)
  }
}
