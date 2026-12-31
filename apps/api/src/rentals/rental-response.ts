import { addDays, saoPauloInstant } from '@favo/shared'
import type { Charge, Rental, RentalSituation, RentalSummary } from '@favo/shared'
import type { Prisma } from '../generated/prisma/client'

/** Nothing else of the renter is read: whether the person uses Favo is not told (AC-37). */
export const WITH_NAMES = { room: { select: { name: true } }, renter: { select: { name: true } } } as const
export type StoredRental = Prisma.RentalGetPayload<{ include: typeof WITH_NAMES }>

/** The days `from` to `to` in Brasília. */
export function inDays(from: string, to = from) {
  return { gte: saoPauloInstant(from, '00:00'), lt: saoPauloInstant(addDays(to, 1), '00:00') }
}

/** The same rule as `situationOf`, for the database. */
export function inSituation(situation: RentalSituation, now: Date): Prisma.RentalWhereInput {
  const charged = { status: 'scheduled', amount: { gt: 0 } }
  if (situation === 'paid') return { ...charged, paidOn: { not: null } }
  return { ...charged, paidOn: null, startsAt: situation === 'due' ? { lte: now } : { gt: now } }
}

export function situationOf({ status, amount, paidOn, startsAt }: Pick<StoredRental, 'status' | 'amount' | 'paidOn' | 'startsAt'>, now: Date): RentalSituation | null {
  if (status === 'cancelled' || !amount?.gt(0)) return null
  if (paidOn) return 'paid'
  return startsAt <= now ? 'due' : 'upcoming'
}

export function toSummary(rental: StoredRental, now = new Date()): RentalSummary {
  return {
    id: rental.id,
    roomId: rental.roomId,
    roomName: rental.room.name,
    renterName: rental.renter?.name ?? null,
    start: rental.startsAt.toISOString(),
    end: rental.endsAt.toISOString(),
    amount: rental.amount?.toFixed(2) ?? null,
    situation: situationOf(rental, now),
  }
}

export function toResponse(rental: StoredRental): Rental {
  return {
    ...toSummary(rental),
    charge: rental.charge as Charge,
    status: rental.status as Rental['status'],
    paidOn: rental.paidOn?.toISOString().slice(0, 10) ?? null,
    seriesId: rental.seriesId,
    revision: rental.revision,
  }
}
