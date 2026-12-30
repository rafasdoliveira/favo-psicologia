import { ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy } from '@nestjs/common'
import { addDays, APPOINTMENT_MESSAGES, BLOCK_MESSAGES, blockedDayOf, isBlockedDay, saoPauloInstant, saoPauloParts } from '@favo/shared'
import type { BlockCreated, BlockData, BlockListQuery, BlockPeriod, BlockPreview, BlockPreviewData, BlockReason, ScheduleBlock, ScheduleBlockList } from '@favo/shared'
import { BackgroundWork } from '../common/background-work'
import { isUuid } from '../common/uuid'
import { Prisma, type ScheduleBlock as StoredBlock } from '../generated/prisma/client'
import { MailService } from '../mail/mail.service'
import { RECIPIENT_FIELDS, recipientOf } from '../patients/recipient'
import { PrismaService } from '../prisma/prisma.service'
import { cancellationEmail } from './cancellation-email'
import { ScheduleSettingsService } from './schedule-settings.service'

export interface Session {
  start: Date
  end: Date
}

const SESSION = { id: true, startsAt: true, endsAt: true, patient: { select: RECIPIENT_FIELDS } } as const

type BlockedAppointment = Prisma.AppointmentGetPayload<{ select: typeof SESSION }>

/** A block of a year may cancel hundreds of sessions: more than Prisma's 5 seconds on a slow database. */
const BLOCK_TIMEOUT_MS = 20_000

/** SPEC-030: the days and hours on which nothing is scheduled. Every query is filtered by the account. */
@Injectable()
export class ScheduleBlocksService implements OnModuleDestroy {
  private readonly background = new BackgroundWork(new Logger(ScheduleBlocksService.name))

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: ScheduleSettingsService,
    private readonly mail: MailService,
  ) {}

  onModuleDestroy() {
    return this.whenIdle()
  }

  whenIdle() {
    return this.background.whenIdle()
  }

  async list(accountId: string, { from, to }: BlockListQuery): Promise<ScheduleBlockList> {
    const blocks = await this.touching(accountId, from, to)
    const days: string[] = []
    for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
    return { blocks: blocks.filter((block) => days.some((day) => isBlockedDay(block, day))) }
  }

  async preview(accountId: string, block: BlockPreviewData): Promise<BlockPreview> {
    return toPreview(await this.sessionsInside(this.prisma, accountId, block))
  }

  /** Blocks and, in the same step, cancels or keeps the sessions she saw; with others there, nothing is saved (AC-7 to AC-10). */
  async create(accountId: string, { sessions, ...data }: BlockData): Promise<BlockCreated> {
    const { block, inside } = await this.prisma.$transaction(
      async (tx) => {
        const found = await this.sessionsInside(tx, accountId, data)
        const seen = new Set(sessions?.ids ?? [])
        if (found.length !== seen.size || found.some(({ id }) => !seen.has(id))) throw sessionsChanged(found)
        const stored = await tx.scheduleBlock.create({ data: { ...data, accountId, from: dateOf(data.from), to: dateOf(data.to) } })
        if (sessions?.action === 'cancel') {
          const { count } = await tx.appointment.updateMany({
            where: { accountId, id: { in: found.map(({ id }) => id) }, status: 'scheduled' },
            data: { status: 'cancelled', cancelledAt: new Date() },
          })
          if (count !== found.length) throw sessionsChanged(await this.sessionsInside(tx, accountId, data))
        }
        return { block: toBlock(stored), inside: found }
      },
      { timeout: BLOCK_TIMEOUT_MS },
    )
    if (sessions?.action === 'cancel') this.background.run('send the notices of a cancellation', () => this.notify(accountId, inside))
    return { block, sessions: inside.length }
  }

  async remove(accountId: string, id: string) {
    const { count } = isUuid(id) ? await this.prisma.scheduleBlock.deleteMany({ where: { id, accountId } }) : { count: 0 }
    if (count === 0) throw new NotFoundException({ message: BLOCK_MESSAGES.notFound })
  }

  /**
   * The sessions, or the 409 with the days that are blocked (AC-14); with `skipBlocked`, the ones that may be scheduled
   * (AC-15). The check and the write are not one transaction, as in the clashes of SPEC-005.
   */
  async allowed(accountId: string, sessions: Session[], { skipBlocked = false } = {}): Promise<Session[]> {
    const blocks = await this.touching(accountId, saoPauloParts(sessions[0].start).date, saoPauloParts(sessions[sessions.length - 1].end).date)
    const checked = sessions.map((session) => ({ session, day: firstBlockedDay(blocks, session) }))
    const free = checked.flatMap(({ session, day }) => (day ? [] : [session]))
    if (free.length === sessions.length || (skipBlocked && free.length > 0)) return free
    const blocked = [...new Set(checked.flatMap(({ day }) => day ?? []))]
    throw new ConflictException({ message: APPOINTMENT_MESSAGES.blocked(blocked), blocked })
  }

  /** The ones that may have a day from `from` to `to`; a weekly one, from its start on. */
  private async touching(accountId: string, from: string, to: string): Promise<ScheduleBlock[]> {
    const blocks = await this.prisma.scheduleBlock.findMany({
      where: { accountId, from: { lte: dateOf(to) }, OR: [{ weekly: true }, { to: { gte: dateOf(from) } }] },
      orderBy: [{ from: 'asc' }, { startTime: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
    })
    return blocks.map(toBlock)
  }

  /** The scheduled sessions that did not start yet and have a part inside the block. */
  private async sessionsInside(tx: Prisma.TransactionClient, accountId: string, block: BlockPeriod) {
    const appointments = await tx.appointment.findMany({
      where: {
        accountId,
        status: 'scheduled',
        startsAt: { gt: new Date(), ...(block.weekly ? {} : { lt: saoPauloInstant(addDays(block.to, 1), '00:00') }) },
        endsAt: { gt: saoPauloInstant(block.from, '00:00') },
      },
      select: SESSION,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    })
    return appointments.filter(({ startsAt, endsAt }) => blockedDayOf(block, startsAt, endsAt))
  }

  /** One e-mail for each person, with every session of theirs; one that fails does not stop the others (AC-12). */
  private async notify(accountId: string, appointments: BlockedAppointment[]) {
    const professionalName = await this.settings.professionalName(accountId)
    const notices = new Map<string, { firstName: string; starts: Date[] }>()
    for (const { patient, startsAt } of appointments) {
      const recipient = recipientOf(patient, saoPauloParts(startsAt).date)
      if (!recipient) continue
      const notice = notices.get(recipient.email) ?? { firstName: recipient.firstName, starts: [] }
      notice.starts.push(startsAt)
      notices.set(recipient.email, notice)
    }
    for (const [to, notice] of notices) {
      const message = cancellationEmail({ to, professionalName, ...notice })
      this.background.run('send the notice of a cancellation', () => this.mail.send(message))
    }
  }
}

function firstBlockedDay(blocks: BlockPeriod[], { start, end }: Session) {
  for (const block of blocks) {
    const day = blockedDayOf(block, start, end)
    if (day) return day
  }
  return null
}

function sessionsChanged(sessions: BlockedAppointment[]) {
  return new ConflictException({ message: BLOCK_MESSAGES.sessionsChanged, ...toPreview(sessions) })
}

function toPreview(appointments: BlockedAppointment[]): BlockPreview {
  return {
    sessions: appointments.map(({ id, startsAt, patient }) => ({ id, patientName: patient.socialName ?? patient.name, start: startsAt.toISOString() })),
  }
}

function toBlock({ id, reason, from, to, startTime, endTime, weekly }: StoredBlock): ScheduleBlock {
  return { id, reason: reason as BlockReason, from: dayOf(from), to: dayOf(to), startTime, endTime, weekly }
}

function dateOf(day: string) {
  return new Date(`${day}T00:00:00Z`)
}

function dayOf(date: Date) {
  return date.toISOString().slice(0, 10)
}
