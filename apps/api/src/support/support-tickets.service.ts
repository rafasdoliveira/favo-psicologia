import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import { AUTH_MESSAGES, searchKey, SUPPORT_MESSAGES, ticketNumberOf } from '@favo/shared'
import type { SupportReplyData, SupportTicket, SupportTicketData, SupportTicketList, SupportTicketListQuery, TicketCloseInput } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { closeTicket, DETAIL, messageAt, noReplyNow, notFound, searched, SUMMARY, toSummary, toTicket } from './ticket'

/** SPEC-013 and SPEC-024: the tickets of a person, seen only by who opened them. */
@Injectable()
export class SupportTicketsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(auth: AuthContext, { search, status, page, size }: SupportTicketListQuery): Promise<SupportTicketList> {
    const where = { AND: [ownedBy(auth), searched(search)], status }
    const [tickets, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        select: SUMMARY,
        orderBy: [{ lastActivityAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.supportTicket.count({ where }),
    ])
    return { tickets: tickets.map(toSummary), total, page, size }
  }

  async get(auth: AuthContext, id: string): Promise<SupportTicket> {
    const ticket = isUuid(id) ? await this.find(auth, id) : null
    if (!ticket) throw notFound()
    return toTicket(ticket)
  }

  async open(auth: AuthContext, data: SupportTicketData): Promise<{ ticket: SupportTicket; created: boolean }> {
    const stored = await this.alreadyStored(auth, data)
    if (stored) return { ticket: toTicket(stored), created: false }
    const linkedToId = await this.closedWithCode(auth, data.linkedCode)
    const now = new Date()
    try {
      const ticket = await this.prisma.supportTicket.create({
        data: {
          id: data.id,
          ...ownedBy(auth),
          subject: data.subject,
          searchKey: searchKey(data.subject),
          createdAt: now,
          ...messageAt(now),
          waitingSince: now,
          linkedToId,
          messages: { create: { author: 'user', text: data.message, createdAt: now } },
        },
        select: DETAIL,
      })
      return { ticket: toTicket(ticket), created: true }
    } catch (error) {
      if (!isTaken(error)) throw error
      // Stored since it was looked for, or the id is of someone else: reading again tells which
      const winner = await this.alreadyStored(auth, data)
      if (winner) return { ticket: toTicket(winner), created: false }
      throw alreadySent()
    }
  }

  /** Any ticket not closed takes a message, which opens again an answered one (SPEC-024, AC-11 to AC-13). */
  async reply(auth: AuthContext, id: string, { id: messageId, message }: SupportReplyData): Promise<{ ticket: SupportTicket; created: boolean }> {
    if (!isUuid(id)) throw notFound()
    const { accountId, userId } = auth
    const created = await this.prisma
      .$transaction(async (tx) => {
        // Messages, answers and closings of the ticket wait for this one: its status and what was sent are the last ones
        const [ticket] = await tx.$queryRaw<{ status: string }[]>`
          SELECT status::text FROM support_tickets
          WHERE id = ${id}::uuid AND account_id = ${accountId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`
        if (!ticket) throw notFound()
        const stored = await tx.supportMessage.findUnique({ where: { id: messageId } })
        if (stored) {
          if (stored.ticketId === id.toLowerCase() && stored.author === 'user' && stored.text === message) return false
          throw messageAlreadySent()
        }
        if (ticket.status === 'closed') throw noReplyNow()
        const now = new Date()
        await tx.supportMessage.create({ data: { id: messageId, ticketId: id, author: 'user', text: message, createdAt: now } })
        await tx.supportTicket.update({
          where: { id },
          // Still open, it keeps its place among the ones that wait for the platform (AC-12)
          data: { ...messageAt(now), ...(ticket.status === 'answered' ? { status: 'open', waitingSince: now } : {}) },
        })
        return true
      })
      .catch((error: unknown) => {
        // The same id sent at once to another ticket
        throw isTaken(error) ? messageAlreadySent() : error
      })
    return { ticket: await this.get(auth, id), created }
  }

  async close(auth: AuthContext, id: string, { lastMessageId }: TicketCloseInput): Promise<SupportTicket> {
    await closeTicket(this.prisma, ownedBy(auth), id, lastMessageId, 'user')
    return this.get(auth, id)
  }

  private find(auth: AuthContext, id: string) {
    return this.prisma.supportTicket.findFirst({ where: { id, ...ownedBy(auth) }, select: DETAIL })
  }

  /** The ticket when it is sent again; the same id with other content is not it (SPEC-013, AC-4; SPEC-024, AC-20). */
  private async alreadyStored(auth: AuthContext, data: SupportTicketData) {
    const stored = await this.find(auth, data.id)
    if (!stored) return null
    const linked = data.linkedCode === null ? null : ticketNumberOf(data.linkedCode)
    if (stored.subject !== data.subject || stored.messages[0].text !== data.message || (stored.linkedTo?.number ?? null) !== linked) throw alreadySent()
    return stored
  }

  /** The same answer for a code that does not exist and for a ticket of someone else or not closed (SPEC-024, AC-19). */
  private async closedWithCode(auth: AuthContext, code: string | null) {
    if (code === null) return null
    const linked = await this.prisma.supportTicket.findFirst({
      where: { ...ownedBy(auth), status: 'closed', number: ticketNumberOf(code)! },
      select: { id: true },
    })
    if (!linked) throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { linkedCode: SUPPORT_MESSAGES.linkedCode } })
    return linked.id
  }
}

function ownedBy({ accountId, userId }: AuthContext) {
  return { accountId, userId }
}

function isTaken(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

function alreadySent() {
  return new ConflictException({ message: SUPPORT_MESSAGES.alreadySent })
}

function messageAlreadySent() {
  return new ConflictException({ message: SUPPORT_MESSAGES.messageAlreadySent })
}
