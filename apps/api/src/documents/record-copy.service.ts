import { Injectable } from '@nestjs/common'
import { addDays, DOCUMENT_MESSAGES, saoPauloInstant, saoPauloParts, todayInSaoPaulo } from '@favo/shared'
import type { AnamnesisAnswers, Care, DocumentType, RecordCopyData } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { CareService } from '../care/care.service'
import { RecordAccessService } from '../care/record-access.service'
import { Prisma } from '../generated/prisma/client'
import { asJson, outdated, sameContent, signerOf, toDocument, WITH_DELIVERY } from './documents.service'
import { recordPage, type RecordContent } from './record-page'

/** SPEC-027: a copy of the whole record, stored as it was handed over. */
@Injectable()
export class RecordCopyService {
  constructor(
    private readonly access: RecordAccessService,
    private readonly care: CareService,
  ) {}

  /** The same copy asked for again is made once (AC-9). */
  async prepare(auth: AuthContext, id: string, { id: copyId, requestedBy, from, to, parts }: RecordCopyData) {
    const asked = { requestedBy, from: from ?? '', to: to ?? '', parts: parts.join(',') }
    await this.access.authorize(auth, id, DOCUMENT_MESSAGES.notYours)
    // Before the transaction, which would wait for a second connection to the database
    const care = await this.care.get(auth, id)
    try {
      return await this.access.change(auth, id, DOCUMENT_MESSAGES.notYours, async (tx, { careRecordId, patientId }) => {
        const stored = await tx.psychologicalDocument.findFirst({ where: { id: copyId, careRecordId }, include: WITH_DELIVERY })
        if (stored) {
          if (stored.type !== 'record' || !sameContent(stored, asked)) throw outdated()
          return { document: toDocument(stored), created: false }
        }
        const date = todayInSaoPaulo()
        const { content, start } = await this.read(tx, auth, { patientId, careRecordId, care, from, to })
        const page = recordPage(content, { parts, from: from ?? start ?? date, to: to ?? date, signer: await signerOf(tx, auth), date })
        const saved = await tx.psychologicalDocument.create({
          data: { id: copyId, careRecordId, type: 'record', content: asked, issuedAt: new Date(), page: asJson(page) },
          include: WITH_DELIVERY,
        })
        return { document: toDocument(saved), created: true }
      })
    } catch (error) {
      // The id is of a document of another patient
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw outdated()
      throw error
    }
  }

  /** `start` is the first day with something of the record, null when there is nothing. */
  private async read(
    tx: Prisma.TransactionClient,
    auth: AuthContext,
    { patientId, careRecordId, care, from, to }: Pick<RecordCopyData, 'from' | 'to'> & { patientId: string; careRecordId: string; care: Care },
  ): Promise<{ content: RecordContent; start: string | null }> {
    const mine = { accountId: auth.accountId, patientId, psychologistId: auth.userId }
    const period = from && to ? { gte: saoPauloInstant(from, '00:00'), lt: saoPauloInstant(addDays(to, 1), '00:00') } : undefined
    const patient = await tx.patient.findUniqueOrThrow({
      where: { id: patientId, accountId: auth.accountId },
      include: { guardians: { orderBy: { position: 'asc' } } },
    })
    const anamnesis = await tx.anamnesis.findFirst({ where: mine })
    const notes = await tx.progressNote.findMany({
      where: { ...mine, sessionAt: period },
      select: { sessionAt: true, text: true },
      orderBy: [{ sessionAt: 'asc' }, { createdAt: 'asc' }],
    })
    const documents = await tx.psychologicalDocument.findMany({
      where: { careRecordId, type: { not: 'record' }, issuedAt: period ?? { not: null } },
      select: { type: true, issuedAt: true },
      orderBy: { issuedAt: 'asc' },
    })
    const issued = documents.map(({ type, issuedAt }) => ({ type: type as DocumentType, issuedOn: saoPauloParts(issuedAt!).date }))
    const days = [care.firstSession, anamnesis?.startedAt, notes[0]?.sessionAt, care.goals[0]?.savedAt]
      .flatMap((instant) => (instant ? saoPauloParts(instant).date : []))
      .concat([...care.referrals, ...care.closings].map(({ date }) => date), issued.slice(0, 1).map(({ issuedOn }) => issuedOn))
      .sort((a, b) => a.localeCompare(b))
    return {
      start: days[0] ?? null,
      content: {
        patient: { ...patient, birthDate: patient.birthDate.toISOString().slice(0, 10) },
        care,
        anamnesis: anamnesis && { model: anamnesis.model, answers: anamnesis.answers as AnamnesisAnswers, finished: anamnesis.finishedAt !== null },
        notes,
        documents: issued,
      },
    }
  }
}
