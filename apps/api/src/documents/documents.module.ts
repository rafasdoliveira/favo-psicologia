import { Module } from '@nestjs/common'
import { CareModule } from '../care/care.module'
import { DocumentDefaultsService } from './document-defaults.service'
import { DocumentsController } from './documents.controller'
import { DocumentsService } from './documents.service'
import { RecordCopyService } from './record-copy.service'

/** The psychological documents of a patient (SPEC-026) and the whole record to hand over (SPEC-027). */
@Module({ imports: [CareModule], controllers: [DocumentsController], providers: [DocumentsService, DocumentDefaultsService, RecordCopyService] })
export class DocumentsModule {}
