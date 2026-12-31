import { randomUUID } from 'node:crypto'
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { AUTH_MESSAGES, inOrderOfName, isShift, RENTAL_MESSAGES, rentalDates, saoPauloInstant, saoPauloParts, shiftLike } from '@favo/shared'
import type { ChangeScope, Charge, Rental, RentalChangeData, RentalChanged, RentalData, RentalList, RentalTaken } from '@favo/shared'
import { isUuid } from '../common/uuid'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { inDays, type StoredRental, toResponse, toSummary, WITH_NAMES } from './rental-response'

interface Time {
  start: Date
  end: Date
}

interface Booking extends Time {
  roomId: string
}

const MAX_CLASHES = 5
/** A series has up to 53 rentals, and may wait for another one in the same room: more than Prisma's 5 seconds on a slow database. */
const WRITE_TIMEOUT_MS = 20_000

/** SPEC-034: the rooms rented by an account. Every query is filtered by the account. */
@Injectable()
export class RentalsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The occupation of a day in Brasília, without the cancelled ones (AC-1, AC-3). */
  async list(accountId: string, date: string): Promise<RentalList> {
    const rentals = await this.prisma.rental.findMany({
      where: { accountId, status: 'scheduled', startsAt: inDays(date) },
      include: WITH_NAMES,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    })
    const now = new Date()
    return { rentals: rentals.map((rental) => toSummary(rental, now)) }
  }

  /** Another account's rental answers as one that does not exist (AC-35). */
  async get(accountId: string, id: string): Promise<Rental> {
    return toResponse(await this.find(this.prisma, accountId, id))
  }

  create(accountId: string, data: RentalData): Promise<RentalList> {
    return this.book(accountId, data, async (tx) => {
      await requireRenter(tx, accountId, data.renterId)
      return data.renterId
    })
  }

  /** Who rents may come from what else is stored with the rentals, in the same transaction (SPEC-035, AC-20). */
  async book(
    accountId: string,
    { date, start, end, repeatUntil, roomId, charge, amount }: Omit<RentalData, 'renterId'>,
    renterOf: (tx: Prisma.TransactionClient) => Promise<string | null>,
  ): Promise<RentalList> {
    const times = rentalDates(date, repeatUntil).map((day) => ({ start: saoPauloInstant(day, start), end: saoPauloInstant(day, end) }))
    const seriesId = times.length > 1 ? randomUUID() : null
    const rows = times.map((time) => ({ id: randomUUID(), accountId, roomId, seriesId, startsAt: time.start, endsAt: time.end, charge, amount }))
    await this.write(async (tx) => {
      const renterId = await renterOf(tx)
      const [room] = await lockRooms(tx, accountId, [roomId])
      if (!room || room.outOfUse) throw refusedField('roomId', RENTAL_MESSAGES.room)
      await rejectTaken(tx, accountId, roomId, times.map((time) => ({ ...time, roomId })))
      await tx.rental.createMany({ data: rows.map((row) => ({ ...row, renterId })) })
    })
    const created = await this.prisma.rental.findMany({ where: { accountId, id: { in: rows.map(({ id }) => id) } }, include: WITH_NAMES, orderBy: { startsAt: 'asc' } })
    return { rentals: created.map((rental) => toSummary(rental)) }
  }

  /** Changes one rental, or it and the following ones of its series (AC-18 to AC-20, AC-23, AC-27). */
  async change(accountId: string, id: string, data: RentalChangeData): Promise<RentalChanged> {
    const changed = await this.write(async (tx) => {
      const target = await this.lockChangeable(tx, accountId, id, data.scope)
      if (target.revision !== data.revision) throw new ConflictException({ message: RENTAL_MESSAGES.outdated })
      const amount = target.renterId === null ? null : data.amount
      if (target.renterId !== null && amount === null) throw refusedField('amount', RENTAL_MESSAGES.amount)
      const newAmount = (target.amount?.toFixed(2) ?? null) !== amount
      if (newAmount && target.paidOn) throw new ConflictException({ message: RENTAL_MESSAGES.undoToChangeAmount })

      const newRoom = data.roomId !== target.roomId
      const start = saoPauloInstant(data.date, data.start)
      const end = saoPauloInstant(data.date, data.end)
      const moved = start.getTime() !== target.startsAt.getTime()
      const resized = end.getTime() - start.getTime() !== target.endsAt.getTime() - target.startsAt.getTime()
      const newCharge = data.charge !== target.charge
      if (!(moved || resized || newRoom || newCharge || newAmount)) return 1

      // The following ones get only what was changed here
      const rentals = [target, ...(data.scope === 'following' ? await followingOf(tx, target) : [])]
      // One of the series may already be in another room, where it stays unless the room is what changes
      const rooms = await lockRooms(tx, accountId, newRoom ? [data.roomId] : rentals.map((rental) => rental.roomId))
      // One already booked in a room that went out of use may stay in it
      if (newRoom && (!rooms[0] || rooms[0].outOfUse)) throw refusedField('roomId', RENTAL_MESSAGES.room)
      // To another shift they all go to that shift, also the ones that had a time of their own
      const newShift = data.charge === 'shift' && (newCharge || resized || data.start !== saoPauloParts(target.startsAt).time)
      const changes = rentals.map((rental) => {
        const roomId = newRoom ? data.roomId : rental.roomId
        const startsAt = shiftLike(rental.startsAt, target.startsAt, start)
        const { date } = saoPauloParts(startsAt)
        if (newShift) return { rental, roomId, start: saoPauloInstant(date, data.start), end: saoPauloInstant(date, data.end) }
        const length = resized ? end.getTime() - start.getTime() : rental.endsAt.getTime() - rental.startsAt.getTime()
        return { rental, roomId, start: startsAt, end: new Date(startsAt.getTime() + length) }
      })
      // One of the series that had a later time of its own
      if (changes.some((change) => saoPauloParts(change.start).date !== saoPauloParts(change.end).date)) throw refusedField('end', RENTAL_MESSAGES.pastMidnight)
      if (moved || resized || newRoom) {
        if (clashAmong(changes)) throw new ConflictException({ message: RENTAL_MESSAGES.seriesClash })
        await rejectTaken(tx, accountId, data.roomId, changes, changes.map(({ rental }) => rental.id))
      }
      for (const { rental, start: startsAt, end: endsAt } of changes) {
        await tx.rental.update({
          where: { id: rental.id, accountId },
          data: {
            startsAt,
            endsAt,
            ...(newRoom ? { roomId: data.roomId } : {}),
            charge: chargeOf((newCharge ? data.charge : rental.charge) as Charge, { start: startsAt, end: endsAt }),
            // A paid one keeps what was paid
            ...(newAmount && !rental.paidOn ? { amount } : {}),
            revision: { increment: 1 },
          },
        })
      }
      return changes.length
    })
    return { rental: await this.get(accountId, id), changed }
  }

  /** Nothing is deleted (AC-21). */
  async cancel(accountId: string, id: string, scope: ChangeScope): Promise<RentalChanged> {
    const changed = await this.write(async (tx) => {
      const target = await this.lockChangeable(tx, accountId, id, scope)
      const rentals = [target, ...(scope === 'following' ? await followingOf(tx, target) : [])]
      const { count } = await tx.rental.updateMany({
        where: { accountId, id: { in: rentals.map((rental) => rental.id) } },
        data: { status: 'cancelled', cancelledAt: new Date(), revision: { increment: 1 } },
      })
      return count
    })
    return { rental: await this.get(accountId, id), changed }
  }

  /** The rental, or the 404 or 409 that says why it cannot be changed (AC-22). */
  async findScheduled(tx: Prisma.TransactionClient, accountId: string, id: string) {
    const rental = await this.find(tx, accountId, id)
    if (rental.status === 'cancelled') throw new ConflictException({ message: RENTAL_MESSAGES.alreadyCancelled })
    return rental
  }

  /** Locked, with the following ones when asked: what is read after it is up to date until the end of the transaction. */
  private async lockChangeable(tx: Prisma.TransactionClient, accountId: string, id: string, scope: ChangeScope) {
    const { seriesId } = await this.findScheduled(tx, accountId, id)
    if (scope === 'following' && seriesId) {
      // Always in the same order, so two changes of a series wait for each other instead of stopping one another
      await tx.$queryRaw`SELECT id FROM rentals WHERE series_id = ${seriesId}::uuid AND account_id = ${accountId}::uuid ORDER BY id FOR UPDATE`
    } else {
      await tx.$queryRaw`SELECT id FROM rentals WHERE id = ${id}::uuid AND account_id = ${accountId}::uuid FOR UPDATE`
    }
    return this.findScheduled(tx, accountId, id)
  }

  private async find(tx: Prisma.TransactionClient, accountId: string, id: string) {
    const rental = isUuid(id) ? await tx.rental.findFirst({ where: { id, accountId }, include: WITH_NAMES }) : null
    if (!rental) throw new NotFoundException({ message: RENTAL_MESSAGES.notFound })
    return rental
  }

  private write<Result>(work: (tx: Prisma.TransactionClient) => Promise<Result>) {
    return this.prisma.$transaction(work, { timeout: WRITE_TIMEOUT_MS, maxWait: WRITE_TIMEOUT_MS })
  }
}

/** Who writes a rental in a room holds it until the end, so two requests at the same moment are seen one after the other (AC-16). */
async function lockRooms(tx: Prisma.TransactionClient, accountId: string, asked: string[]) {
  const ids = asked.filter(isUuid)
  if (ids.length === 0) return []
  // Always in the same order, so two that need the same rooms wait for each other instead of stopping one another
  await tx.$queryRaw`SELECT id FROM rooms WHERE id = ANY(${ids}::uuid[]) AND account_id = ${accountId}::uuid ORDER BY id FOR UPDATE`
  return tx.room.findMany({ where: { id: { in: ids }, accountId }, select: { id: true, name: true, outOfUse: true } })
}

/** Another account's renter gets the same answer as one that does not exist (AC-35). */
async function requireRenter(tx: Prisma.TransactionClient, accountId: string, id: string | null) {
  if (id === null) return
  const renter = isUuid(id) ? await tx.renter.findFirst({ where: { id, accountId }, select: { id: true } }) : null
  if (!renter) throw refusedField('renterId', RENTAL_MESSAGES.renter)
}

/** The ones of the series after this one, without the cancelled. */
async function followingOf(tx: Prisma.TransactionClient, target: StoredRental) {
  if (!target.seriesId) return []
  return tx.rental.findMany({
    where: { accountId: target.accountId, seriesId: target.seriesId, status: 'scheduled', startsAt: { gt: target.startsAt } },
    include: WITH_NAMES,
    orderBy: { startsAt: 'asc' },
  })
}

const overlaps = (time: Time, rental: { startsAt: Date; endsAt: Date }) => rental.startsAt < time.end && rental.endsAt > time.start

/** If two of these, all of the same series, would be in one room at the same time. */
const clashAmong = (bookings: Booking[]) =>
  bookings.some((one, index) => bookings.slice(index + 1).some((other) => one.roomId === other.roomId && one.start < other.end && one.end > other.start))

/** One of a series that had a charge of its own and is moved out of the hours of a shift is no longer charged by it. */
function chargeOf(charge: Charge, { start, end }: Time): Charge {
  return charge === 'shift' && !isShift({ start: saoPauloParts(start).time, end: saoPauloParts(end).time }) ? 'hour' : charge
}

/**
 * A room already taken is always refused, with another one free at all these times (AC-12 to AC-15). `asked` is the room of the
 * form, which is not offered back even when what is taken is the room of another one of the series. `ignored` are being moved.
 */
async function rejectTaken(tx: Prisma.TransactionClient, accountId: string, asked: string, bookings: Booking[], ignored: string[] = []) {
  const others = await tx.rental.findMany({
    where: {
      accountId,
      status: 'scheduled',
      id: { notIn: ignored },
      startsAt: { lt: new Date(Math.max(...bookings.map(({ end }) => end.getTime()))) },
      endsAt: { gt: new Date(Math.min(...bookings.map(({ start }) => start.getTime()))) },
    },
    select: { roomId: true, startsAt: true, endsAt: true, renter: { select: { name: true } }, room: { select: { name: true } } },
    orderBy: { startsAt: 'asc' },
  })
  const inTheWay = (booking: Booking) => others.filter((rental) => rental.roomId === booking.roomId && overlaps(booking, rental))
  const first = bookings.flatMap(inTheWay).at(0)
  if (!first) return
  const { roomId, room } = first
  const clashes = others.filter((rental) => rental.roomId === roomId && bookings.some((booking) => inTheWay(booking).includes(rental)))
  const taken = new Set(others.filter((rental) => bookings.some((booking) => overlaps(booking, rental))).map((rental) => rental.roomId))
  const rooms = await tx.room.findMany({ where: { accountId, outOfUse: false }, select: { id: true, name: true } })
  // The room offered takes all of them
  const fits = !clashAmong(bookings.map((booking) => ({ ...booking, roomId: asked })))
  const dates = bookings.filter((booking) => booking.roomId === roomId && inTheWay(booking).length > 0).length
  const body: RentalTaken = {
    message: bookings.length > 1 ? RENTAL_MESSAGES.takenInDates(room.name, dates, bookings.length) : RENTAL_MESSAGES.taken(room.name),
    taken: {
      roomName: room.name,
      dates,
      of: bookings.length,
      clashes: clashes.slice(0, MAX_CLASHES).map(({ renter, startsAt, endsAt }) => ({ renterName: renter?.name ?? null, start: startsAt.toISOString(), end: endsAt.toISOString() })),
      more: Math.max(clashes.length - MAX_CLASHES, 0),
      free: (fits && inOrderOfName(rooms).find(({ id }) => id !== asked && !taken.has(id))) || null,
    },
  }
  throw new ConflictException(body)
}

function refusedField(field: string, message: string) {
  return new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { [field]: message } })
}
