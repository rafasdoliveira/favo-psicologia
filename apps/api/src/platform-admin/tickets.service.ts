import { ConflictException, Injectable } from '@nestjs/common'
import { PLATFORM_TICKET_MESSAGES } from '@favo/shared'
import type { PlatformTicket, PlatformTicketList, PlatformTicketListQuery, TicketAnswerData, TicketCloseInput } from '@favo/shared'
import { isUuid } from '../common/uuid'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { closeTicket, DETAIL, messageAt, noReplyNow, notFound, searched, SUMMARY, toSummary, toTicket } from '../support/ticket'

/** Of who opened it, only the name, the e-mail and the name of the account leave the database (SPEC-024, AC-31). */
const OPENER = { user: { select: { name: true, email: true } }, account: { select: { name: true } } } satisfies Prisma.SupportTicketSelect
const LISTED = { ...SUMMARY, ...OPENER }
const READ = { ...DETAIL, ...OPENER }

type Opener = Prisma.SupportTicketGetPayload<{ select: typeof OPENER }>

/** SPEC-015 and SPEC-024: the support tickets of every account, as the platform admin answers and closes them. */
@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ search, status, page, size }: PlatformTicketListQuery): Promise<PlatformTicketList> {
    const where = { ...searched(search, (key) => [{ account: { searchKey: { contains: key } } }]), status }
    const [tickets, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        select: LISTED,
        // An open one waits for the platform: who has waited longest comes first (SPEC-024, AC-21)
        orderBy: status === 'open' ? [{ waitingSince: 'asc' }, { id: 'asc' }] : [{ lastActivityAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.supportTicket.count({ where }),
    ])
    return { tickets: tickets.map((ticket) => ({ ...toSummary(ticket), ...openerOf(ticket) })), total, page, size }
  }

  async get(id: string): Promise<PlatformTicket> {
    const ticket = isUuid(id) ? await this.prisma.supportTicket.findUnique({ where: { id }, select: READ }) : null
    if (!ticket) throw notFound()
    return { ...toTicket(ticket), ...openerOf(ticket) }
  }

  /** Only an open ticket takes an answer, and only to its last message: the platform answers once and waits (AC-6, AC-8; SPEC-024, AC-23). */
  async answer(id: string, { message, lastMessageId }: TicketAnswerData): Promise<PlatformTicket> {
    if (!isUuid(id)) throw notFound()
    await this.prisma.$transaction(async (tx) => {
      // Messages, answers and closings of the ticket wait for this one: what is read after it is up to date
      await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${id}::uuid FOR UPDATE`
      const ticket = await tx.supportTicket.findUnique({ where: { id }, select: { status: true, messages: { ...DETAIL.messages, select: { id: true } } } })
      if (!ticket) throw notFound()
      if (ticket.status !== 'open') throw noReplyNow()
      if (ticket.messages.at(-1)?.id !== lastMessageId) throw new ConflictException({ message: PLATFORM_TICKET_MESSAGES.newMessage })
      const now = new Date()
      await tx.supportMessage.create({ data: { ticketId: id, author: 'platform', text: message, createdAt: now } })
      await tx.supportTicket.update({ where: { id }, data: { status: 'answered', ...messageAt(now) } })
    })
    return this.get(id)
  }

  /** Closes it when the last message is the one the admin saw; a closed one is answered as it is (AC-9, AC-10). */
  async close(id: string, { lastMessageId }: TicketCloseInput): Promise<PlatformTicket> {
    await closeTicket(this.prisma, {}, id, lastMessageId, 'platform')
    return this.get(id)
  }
}

function openerOf({ user, account }: Opener) {
  return { openedBy: { name: user.name, email: user.email }, accountName: account.name }
}
