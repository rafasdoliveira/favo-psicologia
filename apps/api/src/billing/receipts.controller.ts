import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Query, StreamableFile } from '@nestjs/common'
import { receiptFileSchema, receiptListQuerySchema, receiptPayerSchema, receiptPeriodSchema, validate } from '@favo/shared'
import type { ReceiptFileData, ReceiptListQuery, ReceiptPayerData, ReceiptPeriod } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { ReceiptFilesService } from './receipt-files.service'
import { ReceiptsService } from './receipts.service'

@Controller('receipts')
export class ReceiptsController {
  constructor(
    private readonly receipts: ReceiptsService,
    private readonly files: ReceiptFilesService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Auth() auth: AuthContext, @Query(new SchemaValidationPipe((query) => validate(receiptListQuerySchema, query))) query: ReceiptListQuery) {
    return this.receipts.list(auth, query)
  }

  @Get('files/preview')
  @Header('Cache-Control', 'no-store')
  preview(@Auth() auth: AuthContext, @Query(new SchemaValidationPipe((query) => validate(receiptPeriodSchema, query))) query: ReceiptPeriod) {
    return this.files.preview(auth, query)
  }

  @Post('files')
  prepare(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(receiptFileSchema, body))) body: ReceiptFileData) {
    return this.files.prepare(auth, body)
  }

  @Get('files/:id')
  @Header('Cache-Control', 'no-store')
  file(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.files.get(auth, id)
  }

  @Get('files/:id/content')
  @Header('Cache-Control', 'no-store')
  async content(@Auth() auth: AuthContext, @Param('id') id: string) {
    const { name, bytes } = await this.files.content(auth, id)
    return new StreamableFile(bytes, { type: 'text/csv; charset=iso-8859-1', disposition: `attachment; filename="${name}"` })
  }

  @Post('files/:id/confirmation')
  @HttpCode(200)
  confirm(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.files.confirm(auth, id)
  }

  @Get(':appointmentId/payer')
  @Header('Cache-Control', 'no-store')
  payer(@Auth() auth: AuthContext, @Param('appointmentId') id: string) {
    return this.receipts.payerOptions(auth.accountId, id)
  }

  @Put(':appointmentId/payer')
  choosePayer(
    @Auth() auth: AuthContext,
    @Param('appointmentId') id: string,
    @Body(new SchemaValidationPipe((body) => validate(receiptPayerSchema, body))) body: ReceiptPayerData,
  ) {
    return this.receipts.choosePayer(auth.accountId, id, body)
  }
}
