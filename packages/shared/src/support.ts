import { z } from 'zod'
import { pageFields } from './patients.js'
import { storableText } from './text.js'

/** Texts of SPEC-013 (open and follow support tickets), as the psychologist reads them. */
export const SUPPORT_MESSAGES = {
  subject: 'Informe o assunto.',
  subjectLimit: 'Use até 120 caracteres.',
  message: 'Escreva a mensagem.',
  messageLimit: 'Use até 5.000 caracteres.',
  id: 'Recarregue a página e tente de novo.',
  noPatientData: 'Não inclua nomes nem dados de pacientes: a equipe da plataforma lê esta mensagem.',
  sent: 'Chamado enviado.',
  replied: 'Resposta enviada.',
  none: 'Nenhum chamado ainda.',
  waiting: 'Aguardando a resposta da equipe.',
  closed: 'Este chamado foi encerrado. Se precisar, abra outro.',
  alreadySent: 'Este chamado já foi enviado. Copie o que digitou e recarregue a página.',
  noReplyNow: 'Este chamado não aceita resposta agora. Copie o que digitou e recarregue a página.',
  notFound: 'Chamado não encontrado.',
  leave: 'O texto digitado será perdido.',
} as const

export type TicketStatus = 'open' | 'answered' | 'closed'

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = { open: 'Aberto', answered: 'Respondido', closed: 'Fechado' }

export const MAX_SUBJECT_LENGTH = 120
export const MAX_TICKET_MESSAGE_LENGTH = 5_000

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
})

export const supportReplySchema = z.object({ message })

export const supportTicketListQuerySchema = z.object(pageFields)

export type SupportTicketInput = z.input<typeof supportTicketSchema>
export type SupportTicketData = z.output<typeof supportTicketSchema>
export type SupportReplyInput = z.input<typeof supportReplySchema>
export type SupportReplyData = z.output<typeof supportReplySchema>
export type SupportTicketListQuery = z.output<typeof supportTicketListQuerySchema>

// ── Contract of the routes ─────────────────────────────────────────────────

export interface SupportTicketSummary {
  id: string
  subject: string
  status: TicketStatus
  openedAt: string
  lastMessageAt: string
}

/** The most recent last message first. */
export interface SupportTicketList {
  tickets: SupportTicketSummary[]
  total: number
  page: number
  size: number
}

export interface SupportMessage {
  id: string
  author: 'user' | 'platform'
  text: string
  sentAt: string
}

/** With every message, the oldest first. */
export interface SupportTicket extends SupportTicketSummary {
  messages: SupportMessage[]
}
