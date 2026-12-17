import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { SUPPORT_MESSAGES } from '@favo/shared'
import type {
  SupportReplyData,
  SupportTicket as SupportTicketResponse,
  SupportTicketData,
  SupportTicketList,
  SupportTicketListQuery,
  SupportTicketSummary,
} from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Prisma, type SupportMessage, type SupportTicket } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const WITH_MESSAGES = { messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } } satisfies Prisma.SupportTicketInclude

type TicketWithMessages = SupportTicket & { messages: SupportMessage[] }

/** SPEC-013: the tickets of a person, seen only by who opened them. */
@Injectable()
export class SupportTicketsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(auth: AuthContext, { page, size }: SupportTicketListQuery): Promise<SupportTicketList> {
    const where = ownedBy(auth)
    const [tickets, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.supportTicket.count({ where }),
    ])
    return { tickets: tickets.map(toSummary), total, page, size }
  }

  async get(auth: AuthContext, id: string): Promise<SupportTicketResponse> {
    const ticket = isUuid(id) ? await this.find(auth, id) : null
    if (!ticket) throw notFound()
    return toResponse(ticket)
  }

  async open(auth: AuthContext, data: SupportTicketData): Promise<{ ticket: SupportTicketResponse; created: boolean }> {
    const stored = await this.alreadyStored(auth, data)
    if (stored) return { ticket: toResponse(stored), created: false }
    const now = new Date()
    try {
      const ticket = await this.prisma.supportTicket.create({
        data: {
          id: data.id,
          ...ownedBy(auth),
          subject: data.subject,
          createdAt: now,
          lastMessageAt: now,
          messages: { create: { author: 'user', text: data.message, createdAt: now } },
        },
        include: WITH_MESSAGES,
      })
      return { ticket: toResponse(ticket), created: true }
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error
      // Stored since it was looked for, or the id is of someone else: reading again tells which
      const winner = await this.alreadyStored(auth, data)
      if (winner) return { ticket: toResponse(winner), created: false }
      throw alreadySent()
    }
  }

  /** Only an answered ticket takes a reply, which opens it again (AC-9, AC-11). */
  async reply(auth: AuthContext, id: string, { message }: SupportReplyData): Promise<SupportTicketResponse> {
    if (!isUuid(id)) throw notFound()
    const ticket = await this.prisma.$transaction(async (tx) => {
      const now = new Date()
      // The status is checked by the update itself: of two replies at once, only one finds it answered
      const { count } = await tx.supportTicket.updateMany({
        where: { id, ...ownedBy(auth), status: 'answered' },
        data: { status: 'open', lastMessageAt: now },
      })
      if (count > 0) await tx.supportMessage.create({ data: { ticketId: id, author: 'user', text: message, createdAt: now } })
      const current = await tx.supportTicket.findFirst({ where: { id, ...ownedBy(auth) }, include: WITH_MESSAGES })
      if (!current) throw notFound()
      if (count === 0) throw new ConflictException({ message: SUPPORT_MESSAGES.noReplyNow })
      return current
    })
    return toResponse(ticket)
  }

  private find(auth: AuthContext, id: string) {
    return this.prisma.supportTicket.findFirst({ where: { id, ...ownedBy(auth) }, include: WITH_MESSAGES })
  }

  /** The ticket when it is sent again; the same id with other content is not it (AC-4). */
  private async alreadyStored(auth: AuthContext, data: SupportTicketData) {
    const stored = await this.find(auth, data.id)
    if (!stored) return null
    if (stored.subject !== data.subject || stored.messages[0].text !== data.message) throw alreadySent()
    return stored
  }
}

function ownedBy({ accountId, userId }: AuthContext) {
  return { accountId, userId }
}

function notFound() {
  return new NotFoundException({ message: SUPPORT_MESSAGES.notFound })
}

function alreadySent() {
  return new ConflictException({ message: SUPPORT_MESSAGES.alreadySent })
}

function toSummary({ id, subject, status, createdAt, lastMessageAt }: SupportTicket): SupportTicketSummary {
  return { id, subject, status, openedAt: createdAt.toISOString(), lastMessageAt: lastMessageAt.toISOString() }
}

function toResponse(ticket: TicketWithMessages): SupportTicketResponse {
  const messages = ticket.messages.map(({ id, author, text, createdAt }) => ({ id, author, text, sentAt: createdAt.toISOString() }))
  return { ...toSummary(ticket), messages }
}
