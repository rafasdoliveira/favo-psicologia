import { z } from 'zod'
import { isRealDate } from './appointments.js'
import { DOCUMENT_MESSAGES } from './documents.js'
import { todayInSaoPaulo } from './patients.js'

/** Texts of SPEC-027 (the whole record to hand over), as the psychologist reads them. */
export const RECORD_COPY_MESSAGES = {
  requestedBy: 'Informe quem pediu.',
  period: 'Informe um período válido, até hoje.',
  parts: 'Escolha ao menos uma parte.',
  made: 'Prontuário gerado.',
  right: 'O paciente tem direito de acesso ao que foi registrado.',
  noEntries: 'Nenhum registro.',
  unfinishedAnamnesis: 'Anamnese ainda não finalizada.',
} as const

/** In the order of the copy. */
export const RECORD_PARTS = ['identification', 'care', 'anamnesis', 'notes', 'documents'] as const
export type RecordPart = (typeof RECORD_PARTS)[number]
export const RECORD_PART_LABELS: Record<RecordPart, string> = {
  identification: 'Identificação',
  care: 'Demanda, objetivos e encerramento',
  anamnesis: 'Anamnese',
  notes: 'Evoluções',
  documents: 'Documentos emitidos',
}

/** Who has the right to the record, and so who may ask for it. */
export const RECORD_REQUESTERS = ['patient', 'guardian'] as const
export type RecordRequester = (typeof RECORD_REQUESTERS)[number]

const day = z.string({ error: RECORD_COPY_MESSAGES.period }).nullish().transform((date) => date || null)

export const recordCopySchema = z
  .object({
    /** Made by the screen, so a copy asked for again after a network failure is the same one. */
    id: z.guid({ error: DOCUMENT_MESSAGES.reload }).toLowerCase(),
    requestedBy: z.enum(RECORD_REQUESTERS, { error: RECORD_COPY_MESSAGES.requestedBy }),
    /** Both null for everything; otherwise the notes and the documents of these days, both included. */
    from: day,
    to: day,
    parts: z
      .array(z.enum(RECORD_PARTS, { error: RECORD_COPY_MESSAGES.parts }), { error: RECORD_COPY_MESSAGES.parts })
      .refine((parts) => parts.length > 0, { error: RECORD_COPY_MESSAGES.parts })
      .transform((parts) => RECORD_PARTS.filter((part) => parts.includes(part))),
  })
  .superRefine(({ from, to }, context) => {
    if (from === null && to === null) return
    if (isRealDate(from) && isRealDate(to) && from <= to && to <= todayInSaoPaulo()) return
    context.addIssue({ code: 'custom', path: ['to'], message: RECORD_COPY_MESSAGES.period })
  })

export type RecordCopyInput = z.input<typeof recordCopySchema>
export type RecordCopyData = z.output<typeof recordCopySchema>
