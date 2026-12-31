import { formatDateBr, longDateBr, monthName, saoPauloParts, SUPPORT_MESSAGES } from '@favo/shared'
import type { SupportMessage, SupportTicket, SupportTicketSummary, TicketReference } from '@favo/shared'

const yearOf = (date: string) => date.slice(0, 4)

/** "Hoje, 08:40", "28/12, 17:12" or, of another year, "28/12/2025, 17:12". */
export function activityAt(instant: string, today: string) {
  const { date, time } = saoPauloParts(instant)
  if (date === today) return `Hoje, ${time}`
  const day = formatDateBr(date)
  return `${yearOf(date) === yearOf(today) ? day.slice(0, 5) : day}, ${time}`
}

/** "Dezembro de 2026" */
function monthOf(instant: string) {
  const { date } = saoPauloParts(instant)
  const month = monthName(date)
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} de ${yearOf(date)}`
}

/** By the month of the last activity, in the order they came. */
export function byMonth<Ticket extends SupportTicketSummary>(tickets: Ticket[]) {
  const months: { month: string; tickets: Ticket[] }[] = []
  for (const ticket of tickets) {
    const month = monthOf(ticket.lastActivityAt)
    const last = months[months.length - 1]
    if (last?.month === month) last.tickets.push(ticket)
    else months.push({ month, tickets: [ticket] })
  }
  return months
}

/** "Aberto em 28/12/2026.", "Aberto hoje.", and when it was closed, when that is known (AC-8). */
export function openedText({ status, openedAt, closedAt }: SupportTicketSummary, today: string) {
  const opened = saoPauloParts(openedAt).date
  const closed = closedAt && saoPauloParts(closedAt).date
  if (closed === opened) return `Aberto e fechado em ${formatDateBr(opened)}.`
  if (closed) return `Aberto em ${formatDateBr(opened)}, fechado em ${formatDateBr(closed)}.`
  if (status === 'closed') return `Aberto em ${formatDateBr(opened)}. Fechado.`
  return opened === today ? 'Aberto hoje.' : `Aberto em ${formatDateBr(opened)}.`
}

export function countOfMessages(count: number) {
  return count === 1 ? '1 mensagem.' : `${count} mensagens.`
}

/** "Hoje, 30 de dezembro", "Terça, 29 de dezembro" or, of another year, "Terça, 30 de dezembro de 2025". */
function dayLabel(date: string, today: string) {
  const long = longDateBr(date)
  if (date === today) return `Hoje, ${long.split(', ')[1]}`
  return yearOf(date) === yearOf(today) ? long : `${long} de ${yearOf(date)}`
}

export type HistoryItem = {
  key: string
  /** The day, before the first item of each day after the first one. */
  day?: string
} & (
  | { kind: 'event'; text: string; at: string | null }
  | { kind: 'link'; text: string; label: string; ticket: TicketReference }
  | { kind: 'message'; message: SupportMessage; author: string }
)

/** What happened in a ticket, the oldest first (AC-9, AC-16, AC-20); `opener` is who opened it, as the one reading calls them. */
export function historyOf(ticket: SupportTicket, opener: string, today: string): HistoryItem[] {
  const items: HistoryItem[] = []
  let lastDay = saoPauloParts(ticket.openedAt).date
  const dayBefore = (instant: string | null) => {
    if (!instant) return undefined
    const { date } = saoPauloParts(instant)
    if (date === lastDay) return undefined
    lastDay = date
    return dayLabel(date, today)
  }

  items.push({ key: 'opened', kind: 'event', text: `${opener} abriu o chamado`, at: ticket.openedAt })
  if (ticket.linkedTo) {
    const { code, subject } = ticket.linkedTo
    items.push({ key: 'linked', kind: 'link', text: `Vinculado ao ${code}: ${subject}`, label: 'Ver conversa', ticket: ticket.linkedTo })
  }
  for (const message of ticket.messages) {
    const author = message.author === 'platform' ? SUPPORT_MESSAGES.team : opener
    items.push({ key: message.id, kind: 'message', day: dayBefore(message.sentAt), message, author })
  }
  if (ticket.status === 'closed') {
    const who = ticket.closedBy === 'user' ? opener : 'A equipe'
    items.push({ key: 'closed', kind: 'event', day: dayBefore(ticket.closedAt), text: `${who} fechou o chamado`, at: ticket.closedAt })
  }
  for (const next of ticket.continuedIn) {
    items.push({ key: next.id, kind: 'link', text: `Este chamado continuou no ${next.code}: ${next.subject}.`, label: 'Ver o chamado novo', ticket: next })
  }
  return items
}
