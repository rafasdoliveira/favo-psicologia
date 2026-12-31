import { z } from 'zod'
import { pageFields } from './patients.js'
import { storableText } from './text.js'

/** Texts of SPEC-013 (open and follow support tickets) and SPEC-024 (as a history), as the psychologist reads them. */
export const SUPPORT_MESSAGES = {
  subject: 'Informe o assunto.',
  subjectLimit: 'Use até 120 caracteres.',
  message: 'Escreva a mensagem.',
  messageLimit: 'Use até 5.000 caracteres.',
  id: 'Recarregue a página e tente de novo.',
  noPatientData: 'Não inclua nomes nem dados de pacientes.',
  sent: 'Chamado enviado.',
  replied: 'Resposta enviada.',
  waiting: 'Aguardando a resposta da equipe',
  alreadySent: 'Este chamado já foi enviado. Copie o que digitou e recarregue a página.',
  noReplyNow: 'Este chamado não aceita resposta agora. Copie o que digitou e recarregue a página.',
  notFound: 'Chamado não encontrado.',
  leave: 'O texto digitado será perdido.',
  // SPEC-024
  about: 'Não inclua dados de pacientes nos chamados.',
  team: 'Suporte Favo',
  none: 'Nenhum chamado ainda',
  noneHint: 'Teve um problema ou uma dúvida? Abra um chamado e a equipe do Favo responde por aqui.',
  found: (count: number) => (count === 1 ? '1 chamado encontrado' : `${count} chamados encontrados`),
  notFoundAny: 'Nenhum chamado encontrado',
  notFoundAnyHint: 'Confira a palavra ou o código. A busca olha o assunto e o código do chamado.',
  askInstead: 'Não achou o que procurava?',
  askInsteadHint: 'Abra um chamado e a equipe responde por aqui.',
  search: 'Informe uma busca de até 200 caracteres.',
  status: 'Escolha entre abertos, respondidos e fechados.',
  copied: 'Código copiado.',
  notCopied: 'Não foi possível copiar. Selecione o código e copie.',
  added: 'Mensagem enviada.',
  messageAlreadySent: 'Esta mensagem já foi enviada. Copie o que digitou e recarregue a página.',
  confirmClose: 'Fechar este chamado?',
  closeEffect: 'Ele não poderá ser reaberto. A conversa continua no histórico e você pode vincular um chamado novo a este.',
  closed: 'Chamado fechado.',
  ended: 'Este chamado foi encerrado e não pode ser reaberto. Se o problema voltar, abra um chamado novo vinculado a este: a equipe verá a conversa anterior.',
  newMessage: 'Chegou uma mensagem nova neste chamado. Recarregue a página antes de fechar.',
  linkedCode: 'Nenhum chamado seu, já fechado, tem este código. Confira.',
  linkedCodeHint: 'Opcional. Vincula a um chamado seu já fechado. Ex.: CH-1038',
} as const

export const TICKET_STATUSES = ['open', 'answered', 'closed'] as const
export type TicketStatus = (typeof TICKET_STATUSES)[number]

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = { open: 'Aberto', answered: 'Respondido', closed: 'Fechado' }

export const MAX_SUBJECT_LENGTH = 120
export const MAX_TICKET_MESSAGE_LENGTH = 5_000

/** The code either side says to the other (SPEC-024): "CH-1038". */
export function ticketCode(number: number) {
  return `CH-${number}`
}

/** The number of "CH-1038", "ch-1038" or "1038"; null when the text is not a code. Up to 9 digits, which the database holds. */
export function ticketNumberOf(code: string) {
  const digits = /^(?:ch-)?(\d{1,9})$/i.exec(code.trim())?.[1]
  return digits ? Number(digits) : null
}

const subject = z
  .string({ error: SUPPORT_MESSAGES.subject })
  .transform((text) => storableText(text).replace(/\s+/g, ' ').trim())
  .refine((text) => text !== '', { error: SUPPORT_MESSAGES.subject })
  .refine((text) => text.length <= MAX_SUBJECT_LENGTH, { error: SUPPORT_MESSAGES.subjectLimit })

const message = z
  .string({ error: SUPPORT_MESSAGES.message })
  .transform(storableText)
  .refine((text) => text.trim() !== '', { error: SUPPORT_MESSAGES.message })
  .refine((text) => text.length <= MAX_TICKET_MESSAGE_LENGTH, { error: SUPPORT_MESSAGES.messageLimit })

export const supportTicketSchema = z.object({
  /** Made by the screen, so a ticket sent again after a network failure is the same one. */
  id: z.guid({ error: SUPPORT_MESSAGES.id }).toLowerCase(),
  subject,
  message,
  /** Of a closed ticket of hers, which this one continues; blank is the same as none (SPEC-024, AC-18, AC-19). */
  linkedCode: z
    .string({ error: SUPPORT_MESSAGES.linkedCode })
    .nullish()
    .transform((code, context) => {
      if (!code?.trim()) return null
      const number = ticketNumberOf(code)
      if (number !== null) return ticketCode(number)
      context.addIssue({ code: 'custom', message: SUPPORT_MESSAGES.linkedCode })
      return z.NEVER
    }),
})

export const supportReplySchema = z.object({
  /** Made by the screen, so a message sent again after a network failure is the same one (SPEC-024, AC-13). */
  id: z.guid({ error: SUPPORT_MESSAGES.id }).toLowerCase(),
  message,
})

const lastMessageId = z.guid({ error: SUPPORT_MESSAGES.id }).toLowerCase()

/** The last message who closes it saw: one that arrived after it keeps the ticket open (SPEC-015, AC-10; SPEC-024, AC-15). */
export const ticketCloseSchema = z.object({ lastMessageId })

/** An answer of the platform, to what was read (SPEC-024, AC-23). */
export const ticketAnswerSchema = z.object({ message, lastMessageId })

/** The lists of both sides: a blank search or status is the same as none (SPEC-024, AC-2, AC-3). */
export const supportTicketListQuerySchema = z.object({
  search: z
    .string({ error: SUPPORT_MESSAGES.search })
    .optional()
    .transform((value) => storableText(value ?? '').trim())
    .refine((value) => value.length <= 200, { error: SUPPORT_MESSAGES.search }),
  status: z.preprocess((value) => (value === '' ? undefined : value), z.enum(TICKET_STATUSES, { error: SUPPORT_MESSAGES.status }).optional()),
  ...pageFields,
})

export type SupportTicketInput = z.input<typeof supportTicketSchema>
export type SupportTicketData = z.output<typeof supportTicketSchema>
export type SupportReplyInput = z.input<typeof supportReplySchema>
export type SupportReplyData = z.output<typeof supportReplySchema>
export type TicketCloseInput = z.output<typeof ticketCloseSchema>
export type TicketAnswerInput = z.input<typeof ticketAnswerSchema>
export type TicketAnswerData = z.output<typeof ticketAnswerSchema>
export type SupportTicketListQuery = z.output<typeof supportTicketListQuerySchema>

// ── Contract of the routes ─────────────────────────────────────────────────

export type TicketSide = 'user' | 'platform'

export interface SupportTicketSummary {
  id: string
  /** Unique in the platform and never reused: "CH-1038". */
  code: string
  subject: string
  status: TicketStatus
  openedAt: string
  lastMessageAt: string
  /** The time of the last message or of the closing, whichever is later. */
  lastActivityAt: string
  /** Null while it is not closed, and in the ones closed before SPEC-024. */
  closedAt: string | null
  /** Null while it is not closed. */
  closedBy: TicketSide | null
}

/** The latest activity first. */
export interface SupportTicketList {
  tickets: SupportTicketSummary[]
  total: number
  page: number
  size: number
}

export interface SupportMessage {
  id: string
  author: TicketSide
  text: string
  sentAt: string
}

export interface TicketReference {
  id: string
  code: string
  subject: string
}

export interface SupportTicket extends SupportTicketSummary {
  /** The oldest first. */
  messages: SupportMessage[]
  /** The one this continues. */
  linkedTo: TicketReference | null
  /** The ones that continue this, the oldest first. */
  continuedIn: TicketReference[]
}
