import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { PLATFORM_TICKET_MESSAGES, SUPPORT_MESSAGES } from '@favo/shared'
import type {
  PlatformTicket,
  PlatformTicketList,
  PlatformTicketListQuery,
  PlatformTicketSummary,
  SupportReplyData,
  TicketCloseInput,
} from '@favo/shared'
import { isUuid } from '../common/uuid'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

/** Of who opened it, only the name and the e-mail leave the database (AC-15). */
const SUMMARY = {
  id: true,
  subject: true,
  status: true,
  createdAt: true,
  lastMessageAt: true,
  user: { select: { name: true, email: true } },
} satisfies Prisma.SupportTicketSelect

const DETAIL = {
  ...SUMMARY,
  messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.SupportTicketSelect

type Summary = Prisma.SupportTicketGetPayload<{ select: typeof SUMMARY }>
type Detail = Prisma.SupportTicketGetPayload<{ select: typeof DETAIL }>

/** SPEC-015: the support tickets of every account, as the platform admin answers and closes them. */
@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ status, page, size }: PlatformTicketListQuery): Promise<PlatformTicketList> {
    // An open one waits for the platform: who has waited longest comes first (AC-1, AC-2)
    const direction = status === 'open' ? 'asc' : 'desc'
    const where = { status }
    const [tickets, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        select: SUMMARY,
        orderBy: [{ lastMessageAt: direction }, { id: direction }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.supportTicket.count({ where }),
    ])
    return { tickets: tickets.map(toSummary), total, page, size }
  }

  async get(id: string): Promise<PlatformTicket> {
    const ticket = isUuid(id) ? await this.prisma.supportTicket.findUnique({ where: { id }, select: DETAIL }) : null
    if (!ticket) throw notFound()
    return toResponse(ticket)
  }

  /** Only an open ticket takes an answer: the platform answers once and waits (AC-6, AC-8). */
  async answer(id: string, { message }: SupportReplyData): Promise<PlatformTicket> {
    if (!isUuid(id)) throw notFound()
    const ticket = await this.prisma.$transaction(async (tx) => {
      const now = new Date()
      // The status is checked by the update itself: of two answers at once, only one finds it open
      const { count } = await tx.supportTicket.updateMany({ where: { id, status: 'open' }, data: { status: 'answered', lastMessageAt: now } })
      if (count > 0) await tx.supportMessage.create({ data: { ticketId: id, author: 'platform', text: message, createdAt: now } })
      const current = await tx.supportTicket.findUnique({ where: { id }, select: DETAIL })
      if (!current) throw notFound()
      if (count === 0) throw new ConflictException({ message: SUPPORT_MESSAGES.noReplyNow })
      return current
    })
    return toResponse(ticket)
  }

  /** Closes it when the last message is the one the admin saw; a closed one is answered as it is (AC-9, AC-10). */
  async close(id: string, { lastMessageId }: TicketCloseInput): Promise<PlatformTicket> {
    const seen = isUuid(id) ? await this.prisma.supportTicket.findUnique({ where: { id }, select: DETAIL }) : null
    if (!seen) throw notFound()
    if (seen.status === 'closed') return toResponse(seen)
    if (seen.messages.at(-1)?.id !== lastMessageId) throw newMessage()
    // Every new message changes the last message time (answer here, reply in SPEC-013): one that arrives now leaves the
    // ticket as it was, since the update waits for its lock and then no longer finds the time it read
    const { count } = await this.prisma.supportTicket.updateMany({
      where: { id, status: { not: 'closed' }, lastMessageAt: seen.lastMessageAt },
      data: { status: 'closed' },
    })
    const current = await this.prisma.supportTicket.findUniqueOrThrow({ where: { id }, select: DETAIL })
    if (count === 0 && current.status !== 'closed') throw newMessage()
    return toResponse(current)
  }
}

function notFound() {
  return new NotFoundException({ message: SUPPORT_MESSAGES.notFound })
}

function newMessage() {
  return new ConflictException({ message: PLATFORM_TICKET_MESSAGES.newMessage })
}

function toSummary({ id, subject, status, createdAt, lastMessageAt, user }: Summary): PlatformTicketSummary {
  return {
    id,
    subject,
    status,
    openedBy: { name: user.name, email: user.email },
    openedAt: createdAt.toISOString(),
    lastMessageAt: lastMessageAt.toISOString(),
  }
}

function toResponse(ticket: Detail): PlatformTicket {
  const messages = ticket.messages.map(({ id, author, text, createdAt }) => ({ id, author, text, sentAt: createdAt.toISOString() }))
  return { ...toSummary(ticket), messages }
}
