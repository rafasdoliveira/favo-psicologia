import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { AUTH_MESSAGES, deliveryProblems, DOCUMENT_MESSAGES, documentPage, documentProblems, readContent, saoPauloParts, todayInSaoPaulo } from '@favo/shared'
import type {
  DeliveryData,
  DocumentContent,
  DocumentCreateData,
  DocumentIssueData,
  DocumentList,
  DocumentPage,
  DocumentSaveData,
  DocumentStatus,
  DocumentSummary,
  DocumentType,
  PsychologicalDocument,
  Recipient,
  RecordCopySummary,
  StoredDocumentType,
} from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { RecordAccessService } from '../care/record-access.service'
import { isUuid } from '../common/uuid'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

export const WITH_DELIVERY = { delivery: true } as const
type Stored = Prisma.PsychologicalDocumentGetPayload<{ include: typeof WITH_DELIVERY }>

/** SPEC-026: the documents of a patient, written, issued and delivered by who follows them. One issued never changes. */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RecordAccessService,
  ) {}

  async list(auth: AuthContext, id: string): Promise<DocumentList> {
    const { careRecordId } = await this.access.authorize(auth, id, DOCUMENT_MESSAGES.notYours)
    if (!careRecordId) return { documents: [], recordCopy: { latest: null, deliveredOn: null } }
    const stored = await this.prisma.psychologicalDocument.findMany({
      where: { careRecordId },
      include: WITH_DELIVERY,
      omit: { page: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
    const summaries = stored.map(toSummary)
    const copies = summaries.filter(({ type }) => type === 'record')
    const documents = summaries.filter(({ type }) => type !== 'record') as DocumentSummary[]
    return { documents, recordCopy: copySummary(copies) }
  }

  async get(auth: AuthContext, id: string, documentId: string): Promise<PsychologicalDocument> {
    const { careRecordId } = await this.access.authorize(auth, id, DOCUMENT_MESSAGES.notYours)
    return toDocument(await this.find(this.prisma, careRecordId, documentId))
  }

  /** The same draft sent again is stored once (AC-13). */
  async create(auth: AuthContext, id: string, { id: documentId, type, content }: DocumentCreateData) {
    try {
      return await this.access.change(auth, id, DOCUMENT_MESSAGES.notYours, async (tx, { careRecordId }) => {
        const stored = await tx.psychologicalDocument.findFirst({ where: { id: documentId, careRecordId }, include: WITH_DELIVERY })
        if (stored) {
          if (stored.type !== type || !sameContent(stored, content)) throw outdated()
          return { document: toDocument(stored), created: false }
        }
        const saved = await tx.psychologicalDocument.create({ data: { id: documentId, careRecordId, type, content }, include: WITH_DELIVERY })
        return { document: toDocument(saved), created: true }
      })
    } catch (error) {
      // The id is of a document of another patient
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw outdated()
      throw error
    }
  }

  async save(auth: AuthContext, id: string, documentId: string, { revision, content: sent }: DocumentSaveData): Promise<PsychologicalDocument> {
    return this.access.change(auth, id, DOCUMENT_MESSAGES.notYours, async (tx, { careRecordId }) => {
      const stored = await this.findDraft(tx, careRecordId, documentId)
      const { content, fields } = readContent(stored.type, sent)
      if (Object.keys(fields).length > 0) throw invalid(fields)
      // The answer of this very save was lost
      if (stored.revision === revision + 1 && sameContent(stored, content)) return toDocument(stored)
      if (stored.revision !== revision) throw outdated()
      const data = { content, revision: revision + 1, savedAt: new Date() }
      return toDocument(await tx.psychologicalDocument.update({ where: { id: stored.id }, data, include: WITH_DELIVERY }))
    })
  }

  /** From here on the text is the one stored, with who signed it that day (AC-9 to AC-12). */
  async issue(auth: AuthContext, id: string, documentId: string, { revision }: DocumentIssueData): Promise<PsychologicalDocument> {
    return this.access.change(auth, id, DOCUMENT_MESSAGES.notYours, async (tx, { careRecordId }) => {
      const stored = await this.findDraft(tx, careRecordId, documentId)
      if (stored.revision !== revision) throw outdated()
      const content = stored.content as DocumentContent
      const date = todayInSaoPaulo()
      const problems = documentProblems(stored.type, content, date)
      if (Object.keys(problems).length > 0) throw invalid(problems)
      const data = { issuedAt: new Date(), page: asJson(documentPage(stored.type, content, { signer: await signerOf(tx, auth), date })) }
      return toDocument(await tx.psychologicalDocument.update({ where: { id: stored.id }, data, include: WITH_DELIVERY }))
    })
  }

  /** Once, of a document already issued (AC-15 to AC-17). */
  async deliver(auth: AuthContext, id: string, documentId: string, delivery: DeliveryData): Promise<PsychologicalDocument> {
    return this.access.change(auth, id, DOCUMENT_MESSAGES.notYours, async (tx, { careRecordId }) => {
      const stored = await this.find(tx, careRecordId, documentId)
      if (!stored.issuedAt) throw new ConflictException({ message: DOCUMENT_MESSAGES.notIssued })
      if (stored.delivery) throw new ConflictException({ message: DOCUMENT_MESSAGES.alreadyDelivered })
      const problems = deliveryProblems(stored.type as StoredDocumentType, dayOf(stored.issuedAt), delivery)
      if (Object.keys(problems).length > 0) throw invalid(problems)
      const { date, to, interviewReason, interview, ...rest } = delivery
      const saved = await tx.documentDelivery.create({
        data: {
          ...rest,
          documentId: stored.id,
          date: new Date(`${date}T00:00:00Z`),
          recipient: to,
          interview,
          // A reason typed before marking the interview says nothing
          interviewReason: interview ? null : interviewReason,
        },
      })
      return toDocument({ ...stored, delivery: saved })
    })
  }

  private async find(db: Prisma.TransactionClient, careRecordId: string | null, documentId: string): Promise<Stored> {
    const stored =
      careRecordId && isUuid(documentId)
        ? await db.psychologicalDocument.findFirst({ where: { id: documentId, careRecordId }, include: WITH_DELIVERY })
        : null
    if (!stored) throw new NotFoundException({ message: DOCUMENT_MESSAGES.notFound })
    return stored
  }

  private async findDraft(db: Prisma.TransactionClient, careRecordId: string, documentId: string) {
    const stored = await this.find(db, careRecordId, documentId)
    if (stored.issuedAt) throw new ConflictException({ message: DOCUMENT_MESSAGES.issued })
    // A copy of the record is born issued
    return { ...stored, type: stored.type as DocumentType }
  }
}

export async function signerOf(db: Prisma.TransactionClient, { userId }: AuthContext) {
  const { name, crp } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, crp: true } })
  return { name, crp: crp ?? '' }
}

export function asJson(page: DocumentPage) {
  return page as unknown as Prisma.InputJsonObject
}

export function sameContent({ content }: Pick<Stored, 'content'>, sent: DocumentContent) {
  const stored = content as DocumentContent
  return Object.entries(sent).every(([id, text]) => stored[id] === text)
}

export function outdated() {
  return new ConflictException({ message: DOCUMENT_MESSAGES.outdated })
}

function invalid(fields: Record<string, string>) {
  return new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields })
}

const dayOf = (instant: Date) => saoPauloParts(instant).date

function statusOf({ issuedAt, delivery }: Pick<Stored, 'issuedAt' | 'delivery'>): DocumentStatus {
  if (delivery) return 'delivered'
  return issuedAt ? 'issued' : 'draft'
}

type StoredSummary = Omit<DocumentSummary, 'type'> & { type: StoredDocumentType }

/** Of the copies of the record, the most recent first. */
function copySummary(copies: StoredSummary[]): RecordCopySummary {
  const [latest] = copies
  const deliveries = copies.flatMap(({ deliveredOn }) => deliveredOn ?? []).sort((a, b) => a.localeCompare(b))
  return {
    latest: latest?.issuedOn ? { id: latest.id, issuedOn: latest.issuedOn, deliveredOn: latest.deliveredOn } : null,
    deliveredOn: deliveries.at(-1) ?? null,
  }
}

function toSummary(stored: Omit<Stored, 'page'>): StoredSummary {
  const { purpose = '', requestedBy = '' } = stored.content as DocumentContent
  return {
    id: stored.id,
    type: stored.type as StoredDocumentType,
    status: statusOf(stored),
    purpose,
    requestedBy,
    startedOn: dayOf(stored.createdAt),
    issuedOn: stored.issuedAt && dayOf(stored.issuedAt),
    deliveredOn: stored.delivery && stored.delivery.date.toISOString().slice(0, 10),
  }
}

export function toDocument(stored: Stored): PsychologicalDocument {
  const { delivery } = stored
  return {
    id: stored.id,
    type: stored.type as StoredDocumentType,
    status: statusOf(stored),
    revision: stored.revision,
    savedAt: stored.savedAt.toISOString(),
    content: stored.content as DocumentContent,
    issuedOn: stored.issuedAt && dayOf(stored.issuedAt),
    page: stored.page as unknown as DocumentPage | null,
    delivery: delivery && {
      date: delivery.date.toISOString().slice(0, 10),
      to: delivery.recipient as Recipient,
      name: delivery.name,
      protocolSigned: delivery.protocolSigned,
      interview: delivery.interview,
      interviewReason: delivery.interviewReason,
      savedAt: delivery.savedAt.toISOString(),
    },
  }
}
