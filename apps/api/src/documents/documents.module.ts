import { Module } from '@nestjs/common'
import { CareModule } from '../care/care.module'
import { DocumentDefaultsService } from './document-defaults.service'
import { DocumentsController } from './documents.controller'
import { DocumentsService } from './documents.service'

/** The psychological documents of a patient (SPEC-026). */
@Module({ imports: [CareModule], controllers: [DocumentsController], providers: [DocumentsService, DocumentDefaultsService] })
export class DocumentsModule {}
