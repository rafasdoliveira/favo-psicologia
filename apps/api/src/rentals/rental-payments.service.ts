import { ConflictException, Injectable } from '@nestjs/common'
import { isCharged, monthPeriod, RENTAL_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { ClinicHome, Rental, RentalMonth, RentalMonthQuery, RentalSituation } from '@favo/shared'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { inDays, inSituation, toSummary, WITH_NAMES } from './rental-response'
import { RentalsService } from './rentals.service'

/** "Uso próprio" is only in the occupation (AC-10, AC-31, AC-32). */
const RENTED = { status: 'scheduled', renterId: { not: null } } as const

/** SPEC-034: what was received for the rooms and what is owed, by the date of the rental. Filtered by the account. */
@Injectable()
export class RentalPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rentals: RentalsService,
  ) {}

  /** Marks as paid today; one already paid keeps its day (AC-25, AC-28). */
  async pay(accountId: string, id: string): Promise<Rental> {
    await this.requireCharged(accountId, id)
    const today = new Date(`${todayInSaoPaulo()}T00:00:00Z`)
    const { count } = await this.prisma.rental.updateMany({ where: { id, accountId, status: 'scheduled', amount: { gt: 0 }, paidOn: null }, data: { paidOn: today } })
    // Cancelled, or left without a charge, since it was read: reading again answers with the reason
    if (count === 0) await this.requireCharged(accountId, id)
    return this.rentals.get(accountId, id)
  }

  async undo(accountId: string, id: string): Promise<Rental> {
    await this.rentals.findScheduled(this.prisma, accountId, id)
    const { count } = await this.prisma.rental.updateMany({ where: { id, accountId, status: 'scheduled' }, data: { paidOn: null } })
    if (count === 0) await this.rentals.findScheduled(this.prisma, accountId, id)
    return this.rentals.get(accountId, id)
  }

  /** The totals of a month and the rentals behind them, the most recent first (AC-29 to AC-31). */
  async month(accountId: string, { month, page, size }: RentalMonthQuery): Promise<RentalMonth> {
    const { from, to } = monthPeriod(month)
    const where = { ...RENTED, accountId, startsAt: inDays(from, to) }
    const now = new Date()
    const [received, due, upcoming, rentals, total] = await this.prisma.$transaction(
      [
        this.total(where, 'paid', now),
        this.total(where, 'due', now),
        this.total(where, 'upcoming', now),
        this.prisma.rental.findMany({ where, include: WITH_NAMES, orderBy: [{ startsAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * size, take: size }),
        this.prisma.rental.count({ where }),
      ],
      // One picture for the five: a payment made in between would be in two totals, or in none
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    )
    return {
      received: amountOf(received),
      due: amountOf(due),
      upcoming: amountOf(upcoming),
      counts: { received: received._count, due: due._count, upcoming: upcoming._count },
      rentals: rentals.map((rental) => toSummary(rental, now)),
      total,
      page,
      size,
    }
  }

  /** The first page of who only sublets (AC-32). */
  async home(accountId: string): Promise<ClinicHome> {
    const now = new Date()
    const today = todayInSaoPaulo(now)
    const { from, to } = monthPeriod(today.slice(0, 7))
    const [rentals, received, due, newRequests] = await this.prisma.$transaction(
      [
        this.prisma.rental.findMany({ where: { ...RENTED, accountId, startsAt: inDays(today) }, include: WITH_NAMES, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }] }),
        this.total({ ...RENTED, accountId, startsAt: inDays(from, to) }, 'paid', now),
        this.total({ ...RENTED, accountId }, 'due', now),
        this.prisma.roomRequest.count({ where: { accountId, status: 'waiting' } }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    )
    return {
      today: rentals.map((rental) => toSummary(rental, now)),
      rooms: new Set(rentals.map(({ roomId }) => roomId)).size,
      month: { received: amountOf(received), paid: received._count },
      due: { amount: amountOf(due), rentals: due._count },
      newRequests,
    }
  }

  private total(where: Prisma.RentalWhereInput, situation: RentalSituation, now: Date) {
    return this.prisma.rental.aggregate({ where: { AND: [where, inSituation(situation, now)] }, _sum: { amount: true }, _count: true })
  }

  private async requireCharged(accountId: string, id: string) {
    const { amount } = await this.rentals.findScheduled(this.prisma, accountId, id)
    if (!isCharged(amount?.toFixed(2) ?? null)) throw new ConflictException({ message: RENTAL_MESSAGES.notCharged })
  }
}

function amountOf({ _sum }: { _sum: { amount: Prisma.Decimal | null } }) {
  return _sum.amount?.toFixed(2) ?? '0.00'
}
