import { ConflictException, NotFoundException } from '@nestjs/common'
import { searchKey, SUPPORT_MESSAGES, ticketCode, ticketNumberOf } from '@favo/shared'
import type { SupportTicket, SupportTicketSummary, TicketReference, TicketSide } from '@favo/shared'
import { literal } from '../common/like'
import { isUuid } from '../common/uuid'
import type { Prisma } from '../generated/prisma/client'
import type { PrismaService } from '../prisma/prisma.service'

// What a ticket is for both sides: who opened it (`SupportTicketsService`) and the platform (`TicketsService`)

const REFERENCE = { select: { id: true, number: true, subject: true } } as const

export const SUMMARY = {
  id: true,
  number: true,
  subject: true,
  status: true,
  createdAt: true,
  lastMessageAt: true,
  lastActivityAt: true,
  closedAt: true,
  closedBy: true,
} satisfies Prisma.SupportTicketSelect

export const DETAIL = {
  ...SUMMARY,
  messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  linkedTo: REFERENCE,
  continuedIn: { ...REFERENCE, orderBy: { number: 'asc' } },
} satisfies Prisma.SupportTicketSelect

type StoredSummary = Prisma.SupportTicketGetPayload<{ select: typeof SUMMARY }>
export type StoredTicket = Prisma.SupportTicketGetPayload<{ select: typeof DETAIL }>

export function toSummary({ id, number, subject, status, createdAt, lastMessageAt, lastActivityAt, closedAt, closedBy }: StoredSummary): SupportTicketSummary {
  return {
    id,
    code: ticketCode(number),
    subject,
    status,
    openedAt: createdAt.toISOString(),
    lastMessageAt: lastMessageAt.toISOString(),
    lastActivityAt: lastActivityAt.toISOString(),
    closedAt: closedAt?.toISOString() ?? null,
    closedBy,
  }
}

export function toTicket(ticket: StoredTicket): SupportTicket {
  return {
    ...toSummary(ticket),
    messages: ticket.messages.map(({ id, author, text, createdAt }) => ({ id, author, text, sentAt: createdAt.toISOString() })),
    linkedTo: ticket.linkedTo && toReference(ticket.linkedTo),
    continuedIn: ticket.continuedIn.map(toReference),
  }
}

function toReference({ id, number, subject }: { id: string; number: number; subject: string }): TicketReference {
  return { id, code: ticketCode(number), subject }
}

/** A whole code finds only that ticket; another text, the subject with it or the number (SPEC-024, AC-2). */
export function searched(search: string, others: (key: string) => Prisma.SupportTicketWhereInput[] = () => []): Prisma.SupportTicketWhereInput {
  if (!search) return {}
  const number = ticketNumberOf(search)
  if (number !== null && /^ch/i.test(search)) return { number }
  const key = literal(searchKey(search))
  return { OR: [{ searchKey: { contains: key } }, ...(number === null ? [] : [{ number }]), ...others(key)] }
}

/** What a new message changes in its ticket. */
export function messageAt(now: Date) {
  return { lastMessageAt: now, lastActivityAt: now }
}

/** Closes it when the last message is the one who closes it saw; a closed one stays as it is (SPEC-015, AC-10; SPEC-024, AC-15). */
export async function closeTicket(prisma: PrismaService, owner: Prisma.SupportTicketWhereInput, id: string, lastMessageId: string, by: TicketSide) {
  const where = { ...owner, id }
  const seen = isUuid(id)
    ? await prisma.supportTicket.findFirst({ where, select: { status: true, lastMessageAt: true, messages: { ...DETAIL.messages, select: { id: true } } } })
    : null
  if (!seen) throw notFound()
  if (seen.status === 'closed') return
  if (seen.messages.at(-1)?.id !== lastMessageId) throw newMessage()
  const now = new Date()
  // Every new message changes the last message time: one that arrives now leaves the ticket as it was, since the update
  // waits for its lock and then no longer finds the time it read
  const { count } = await prisma.supportTicket.updateMany({
    where: { ...where, status: { not: 'closed' }, lastMessageAt: seen.lastMessageAt },
    data: { status: 'closed', closedAt: now, closedBy: by, lastActivityAt: now },
  })
  if (count > 0) return
  const current = await prisma.supportTicket.findFirst({ where, select: { status: true } })
  if (current?.status !== 'closed') throw newMessage()
}

export function notFound() {
  return new NotFoundException({ message: SUPPORT_MESSAGES.notFound })
}

export function noReplyNow() {
  return new ConflictException({ message: SUPPORT_MESSAGES.noReplyNow })
}

function newMessage() {
  return new ConflictException({ message: SUPPORT_MESSAGES.newMessage })
}
