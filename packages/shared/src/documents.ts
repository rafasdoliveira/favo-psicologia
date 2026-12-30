import { z } from 'zod'
import { formatDateBr, isRealDate, saoPauloParts } from './appointments.js'
import { DOCUMENT_MODELS, DOCUMENT_TYPES, documentFields, VALIDITIES } from './document-models.js'
import type { DocumentField, DocumentType } from './document-models.js'
import type { DocumentContent, DocumentPage } from './document-text.js'
import { todayInSaoPaulo } from './patients.js'
import { storableText } from './text.js'

/** Texts of SPEC-026 (the psychological documents), as the psychologist reads them. */
export const DOCUMENT_MESSAGES = {
  type: 'Escolha o tipo do documento.',
  reload: 'Recarregue a página e tente de novo.',
  lineLimit: 'Use até 200 caracteres.',
  textLimit: 'Use até 20.000 caracteres.',
  date: 'Informe uma data válida, até hoje.',
  period: 'Informe uma data a partir do início do acompanhamento, até hoje.',
  notFound: 'Documento não encontrado.',
  notYours: 'Somente quem acompanha o paciente pode ver os documentos.',
  outdated: 'Este documento foi alterado em outra aba ou aparelho. Copie o que digitou e recarregue a página.',
  issued: 'Este documento já foi emitido e não pode ser alterado.',
  incomplete: 'Falta preencher o que está indicado.',
  leave: 'O que foi digitado será perdido.',
  draftSaved: 'Rascunho salvo.',
  none: 'Nenhum documento ainda.',
  notIssued: 'Emita o documento antes de registrar a entrega.',
  alreadyDelivered: 'A entrega deste documento já foi registrada.',
  deliverySaved: 'Entrega registrada.',
  deliveryDate: 'Informe uma data entre a emissão e hoje.',
  recipient: 'Escolha quem recebeu.',
  recipientName: 'Informe o nome de quem recebeu.',
  interviewReason: 'Escreva por que não houve entrevista devolutiva.',
} as const

const MAX_LINE = 200
const MAX_TEXT = 20_000

/** `record` is a copy of the whole record (SPEC-027), which is only issued and delivered as the others. */
export type StoredDocumentType = DocumentType | 'record'

const version = z.int({ error: DOCUMENT_MESSAGES.reload }).min(1, { error: DOCUMENT_MESSAGES.reload })
const content = z.record(z.string(), z.string({ error: DOCUMENT_MESSAGES.reload }), { error: DOCUMENT_MESSAGES.reload }).optional()

/** Only the fields of this kind, cleaned; a draft may be incomplete, but not too long to store (AC-7). */
export function readContent(type: DocumentType, sent: DocumentContent = {}): { content: DocumentContent; fields: Record<string, string> } {
  const read: DocumentContent = {}
  const fields: Record<string, string> = {}
  for (const { id, kind } of documentFields(type)) {
    // An own property: a content without "constructor" does not have one
    const text = storableText(Object.hasOwn(sent, id) ? sent[id] : '').trim()
    if (kind === 'text' && text.length > MAX_TEXT) fields[id] = DOCUMENT_MESSAGES.textLimit
    if (kind !== 'text' && text.length > MAX_LINE) fields[id] = DOCUMENT_MESSAGES.lineLimit
    read[id] = text
  }
  return { content: read, fields }
}

function checkContent(type: DocumentType, sent: DocumentContent | undefined, context: z.RefinementCtx) {
  const { content: read, fields } = readContent(type, sent)
  for (const [id, message] of Object.entries(fields)) context.addIssue({ code: 'custom', path: [id], message })
  return read
}

export const documentCreateSchema = z
  .object({
    /** Made by the screen, so a save repeated after a network failure is the same document. */
    id: z.guid({ error: DOCUMENT_MESSAGES.reload }).toLowerCase(),
    type: z.enum(DOCUMENT_TYPES, { error: DOCUMENT_MESSAGES.type }),
    content,
  })
  .transform((data, context) => ({ ...data, content: checkContent(data.type, data.content, context) }))

/** The fields are the ones of the kind of the document, which only the API knows: see `readContent`. */
export const documentSaveSchema = z.object({ revision: version, content })
export const documentIssueSchema = z.object({ revision: version })

function problemOf({ kind, required }: DocumentField, text: string, today: string) {
  if (!text) return required
  if (kind === 'date' && !(isRealDate(text) && text <= today)) return DOCUMENT_MESSAGES.date
  if (kind === 'validity' && !(VALIDITIES as readonly string[]).includes(text)) return required
  return undefined
}

/** What keeps a document from being issued, by field; empty when nothing does (AC-10). */
export function documentProblems(type: DocumentType, sent: DocumentContent, today = todayInSaoPaulo()): Record<string, string> {
  const { content: read, fields } = readContent(type, sent)
  for (const field of documentFields(type)) {
    const problem = problemOf(field, read[field.id], today)
    if (problem) fields[field.id] ??= problem
  }
  if (read.until && !fields.since && !fields.until && read.until < read.since) fields.until = DOCUMENT_MESSAGES.period
  return fields
}

// ── Delivery ───────────────────────────────────────────────────────────────

export const RECIPIENTS = ['patient', 'guardian', 'requester', 'other'] as const
export type Recipient = (typeof RECIPIENTS)[number]
export const RECIPIENT_LABELS: Record<Recipient, string> = {
  patient: 'Paciente',
  guardian: 'Responsável legal',
  requester: 'Quem pediu',
  other: 'Outra pessoa',
}

/** Who a document can be handed to: a copy of the record, only to who has the right to it (SPEC-027, AC-7). */
export function recipientsOf(type: StoredDocumentType): readonly Recipient[] {
  return type === 'record' ? ['patient', 'guardian'] : RECIPIENTS
}

export function interviewOf(type: StoredDocumentType) {
  return type === 'record' ? 'optional' : DOCUMENT_MODELS[type].interview
}

export const deliverySchema = z.object({
  date: z
    .unknown()
    .refine((date) => isRealDate(date) && date <= todayInSaoPaulo(), { error: DOCUMENT_MESSAGES.deliveryDate })
    .transform((date) => date as string),
  to: z.enum(RECIPIENTS, { error: DOCUMENT_MESSAGES.recipient }),
  name: z
    .string({ error: DOCUMENT_MESSAGES.recipientName })
    .transform((name) => storableText(name).trim())
    .refine((name) => name !== '', { error: DOCUMENT_MESSAGES.recipientName })
    .refine((name) => name.length <= MAX_LINE, { error: DOCUMENT_MESSAGES.lineLimit }),
  protocolSigned: z.boolean({ error: DOCUMENT_MESSAGES.reload }),
  interview: z.boolean({ error: DOCUMENT_MESSAGES.reload }),
  interviewReason: z
    .string({ error: DOCUMENT_MESSAGES.interviewReason })
    .nullish()
    .transform((reason) => storableText(reason ?? '').trim() || null)
    .refine((reason) => reason === null || reason.length <= MAX_TEXT, { error: DOCUMENT_MESSAGES.textLimit }),
})

/** What the delivery of this document cannot have, by field (AC-16, AC-17). */
export function deliveryProblems(type: StoredDocumentType, issuedOn: string, delivery: DeliveryData): Record<string, string> {
  return {
    ...(delivery.date < issuedOn ? { date: DOCUMENT_MESSAGES.deliveryDate } : {}),
    ...(recipientsOf(type).includes(delivery.to) ? {} : { to: DOCUMENT_MESSAGES.recipient }),
    ...(interviewOf(type) === 'required' && !delivery.interview && !delivery.interviewReason ? { interviewReason: DOCUMENT_MESSAGES.interviewReason } : {}),
  }
}

export type DocumentCreateInput = z.input<typeof documentCreateSchema>
export type DocumentCreateData = z.output<typeof documentCreateSchema>
export type DocumentSaveInput = z.input<typeof documentSaveSchema>
export type DocumentSaveData = z.output<typeof documentSaveSchema>
export type DocumentIssueData = z.output<typeof documentIssueSchema>
export type DeliveryInput = z.input<typeof deliverySchema>
export type DeliveryData = z.output<typeof deliverySchema>

// ── Contract of the routes ─────────────────────────────────────────────────

export type DocumentStatus = 'draft' | 'issued' | 'delivered'
export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = { draft: 'Rascunho', issued: 'Falta entregar', delivered: 'Entregue' }

export interface Delivery extends DeliveryData {
  savedAt: string
}

/** One of the list, without its text. The dates are of Brasília. */
export interface DocumentSummary {
  id: string
  type: DocumentType
  status: DocumentStatus
  purpose: string
  requestedBy: string
  startedOn: string
  issuedOn: string | null
  deliveredOn: string | null
}

/** What is said of the copies of the whole record (SPEC-027), which are not in the list. */
export interface RecordCopySummary {
  /** The last one made, delivered or not. */
  latest: { id: string; issuedOn: string; deliveredOn: string | null } | null
  /** When the last delivery of any of them was. */
  deliveredOn: string | null
}

export interface DocumentList {
  /** The most recent first. */
  documents: DocumentSummary[]
  recordCopy: RecordCopySummary
}

export interface PsychologicalDocument {
  id: string
  type: StoredDocumentType
  status: DocumentStatus
  /** Goes up at each save; sent back in the next one. */
  revision: number
  savedAt: string
  /** What was typed or, in a copy of the record, what was asked for. */
  content: DocumentContent
  issuedOn: string | null
  /** Exactly what was issued; null in a draft. */
  page: DocumentPage | null
  delivery: Delivery | null
}

/** What a new document is filled in with, empty when it is not known. */
export interface DocumentDefaults {
  name: string
  requestedBy: string
  since: string
  until: string
  /** "às segundas-feiras, das 09:00 às 09:50" */
  schedule: string
  place: string
  meetings: string
  duration: string
  /** The demand in the care (SPEC-025), offered as a base. */
  demand: string
}

/** A new document of this kind, with what is already known. */
export function startContent(type: DocumentType, defaults: DocumentDefaults): DocumentContent {
  const { demand: _, ...known } = defaults
  const { content: read } = readContent(type, { ...known, heard: defaults.name, validity: DOCUMENT_MODELS[type].defaultValidity, secrecy: 'yes' })
  return read
}

/** "Emitida e entregue em 30/12/2026.", "Começado em 28/12/2026." */
export function documentSubtitle({ type, purpose, requestedBy, startedOn, issuedOn, deliveredOn }: DocumentSummary) {
  const { feminine } = DOCUMENT_MODELS[type]
  const ending = feminine ? 'a' : 'o'
  const about = () => {
    if (type === 'declaration' || type === 'certificate') return purpose && `${purpose.replace(/[.\s]+$/, '')}. `
    return requestedBy && `Pedido por ${requestedBy.replace(/[.\s]+$/, '')}. `
  }
  const when = () => {
    if (!issuedOn) return `Começad${ending} em ${formatDateBr(startedOn)}.`
    if (!deliveredOn) return `Emitid${ending} em ${formatDateBr(issuedOn)}.`
    if (deliveredOn === issuedOn) return `Emitid${ending} e entregue em ${formatDateBr(issuedOn)}.`
    return `Emitid${ending} em ${formatDateBr(issuedOn)} e entregue em ${formatDateBr(deliveredOn)}.`
  }
  return `${about()}${when()}`
}

/** "Emitida em 30/12/2026. Para corrigir, emita outra: esta continua guardada." */
export function issuedText(type: DocumentType, issuedOn: string) {
  const { feminine } = DOCUMENT_MODELS[type]
  return feminine
    ? `Emitida em ${formatDateBr(issuedOn)}. Para corrigir, emita outra: esta continua guardada.`
    : `Emitido em ${formatDateBr(issuedOn)}. Para corrigir, emita outro: este continua guardado.`
}

/** "Relatório emitido." */
export function issuedNotice(type: DocumentType) {
  const { short, feminine } = DOCUMENT_MODELS[type]
  return `${short.charAt(0).toUpperCase()}${short.slice(1)} emitid${feminine ? 'a' : 'o'}.`
}

/** "Rascunho salvo às 10:42." */
export function draftSavedText(savedAt: string) {
  const { date, time } = saoPauloParts(savedAt)
  return date === todayInSaoPaulo() ? `Rascunho salvo às ${time}.` : `Rascunho salvo em ${formatDateBr(date)} às ${time}.`
}
