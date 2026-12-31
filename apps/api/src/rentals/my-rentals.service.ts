import { Injectable } from '@nestjs/common'
import { DECLINED_DAYS } from '@favo/shared'
import type { MyRental, MyRentals, MyRequest } from '@favo/shared'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { situationOf } from './rental-response'
import { timeOf } from './room-requests.service'

const DAY_MS = 24 * 60 * 60 * 1000
const PLACE = { account: { select: { name: true, clinicPlace: { select: { name: true } } } } } as const
const WITH_PLACE = { ...PLACE, room: { select: { name: true } } } as const

/** SPEC-035: the rentals of who rents, in any clinic, only of the records linked to the own account (AC-36). */
@Injectable()
export class MyRentalsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(accountId: string, { page, size }: { page: number; size: number }): Promise<MyRentals> {
    const now = new Date()
    const mine = { renter: { linkedAccountId: accountId } } satisfies Prisma.RentalWhereInput
    const [toEnd, ended] = [
      { ...mine, endsAt: { gt: now } },
      { ...mine, endsAt: { lte: now } },
    ]
    const skip = (page - 1) * size
    return this.prisma.$transaction(
      async (tx) => {
        const [ahead, behind] = [await tx.rental.count({ where: toEnd }), await tx.rental.count({ where: ended })]
        // The ones still to end, the nearest first, and then the others, the most recent first, as one list (AC-32)
        const next = skip < ahead ? await tx.rental.findMany({ where: toEnd, include: WITH_PLACE, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], skip, take: size }) : []
        const rest = size - next.length
        const past = rest > 0 ? await tx.rental.findMany({ where: ended, include: WITH_PLACE, orderBy: [{ startsAt: 'desc' }, { id: 'desc' }], skip: Math.max(skip - ahead, 0), take: rest }) : []
        const requests = await tx.roomRequest.findMany({
          where: { requesterId: accountId, OR: [{ status: 'waiting' }, { status: 'declined', answeredAt: { gt: new Date(now.getTime() - DECLINED_DAYS * DAY_MS) } }] },
          include: WITH_PLACE,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        })
        return {
          requests: requests.map((request): MyRequest => ({ ...timeOf(request), id: request.id, roomName: request.room.name, placeName: placeNameOf(request.account), status: request.status as MyRequest['status'] })),
          rentals: [...next, ...past].map((rental) => toMine(rental, now)),
          total: ahead + behind,
          page,
          size,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    )
  }
}

export const placeNameOf = ({ name, clinicPlace }: { name: string; clinicPlace: { name: string } | null }) => clinicPlace?.name ?? name

function toMine(rental: Prisma.RentalGetPayload<{ include: typeof WITH_PLACE }>, now: Date): MyRental {
  return {
    id: rental.id,
    placeName: placeNameOf(rental.account),
    roomName: rental.room.name,
    start: rental.startsAt.toISOString(),
    end: rental.endsAt.toISOString(),
    amount: rental.amount?.toFixed(2) ?? '0.00',
    status: rental.status as MyRental['status'],
    situation: situationOf(rental, now),
  }
}
