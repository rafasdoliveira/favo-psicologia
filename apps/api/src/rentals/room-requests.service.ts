import { ConflictException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common'
import { CLINIC_MESSAGES, crpKey, REQUEST_LIMIT, ROOM_MESSAGES, TOO_MANY_ATTEMPTS } from '@favo/shared'
import type { ReceivedRequest, ReceivedRequests, RentalList, RequestAcceptData, RequestedTime, RoomRequestData, RoomRequestStatus, Shift } from '@favo/shared'
import { isUniqueViolation } from '../auth/sign-up.service'
import { isUuid } from '../common/uuid'
import type { Prisma, RoomRequest } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { RentalsService } from './rentals.service'
import { inSearch } from './room-search.service'

const HOUR_MS = 60 * 60 * 1000

/** SPEC-035: who wants a room asks, and who sublets it answers. */
@Injectable()
export class RoomRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rentals: RentalsService,
  ) {}

  /** The name and the CRP are the ones of who is signed in (AC-17). */
  async send(auth: { accountId: string; userId: string }, roomId: string, { phone, message, weekday, shift, startsOn }: RoomRequestData): Promise<{ id: string }> {
    const room = isUuid(roomId) ? await this.prisma.room.findFirst({ where: { AND: [inSearch(auth.accountId), { id: roomId }] }, select: { accountId: true } }) : null
    if (!room) throw new NotFoundException({ message: ROOM_MESSAGES.gone })
    const { name, crp } = await this.prisma.user.findUniqueOrThrow({ where: { id: auth.userId }, select: { name: true, crp: true } })
    // Who sees patients always has one (SPEC-032)
    const own = { name, crp: crp ?? '', crpKey: crpKey(crp ?? '') }
    const data = { ...own, phone, message, weekday, shift, startsOn: new Date(`${startsOn}T00:00:00Z`), roomId, accountId: room.accountId, requesterId: auth.accountId }
    return this.prisma
      .$transaction(async (tx) => {
        // One at a time by account, or several sent at once would all be within the limit (AC-16)
        await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${auth.accountId}::uuid FOR NO KEY UPDATE`
        const recent = await tx.roomRequest.count({ where: { requesterId: auth.accountId, createdAt: { gt: new Date(Date.now() - REQUEST_LIMIT.hours * HOUR_MS) } } })
        if (recent >= REQUEST_LIMIT.count) throw new HttpException({ message: TOO_MANY_ATTEMPTS }, HttpStatus.TOO_MANY_REQUESTS)
        return tx.roomRequest.create({ data, select: { id: true } })
      })
      .catch((error: unknown) => {
        // The database decides, also between two sent at the same moment (AC-15)
        if (!isUniqueViolation(error)) throw error
        throw new ConflictException({ message: ROOM_MESSAGES.alreadyAsked })
      })
  }

  async received(accountId: string, { page, size }: { page: number; size: number }): Promise<ReceivedRequests> {
    const where = { accountId }
    const [requests, total] = await this.prisma.$transaction([
      this.prisma.roomRequest.findMany({ where, include: { room: { select: { name: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * size, take: size }),
      this.prisma.roomRequest.count({ where }),
    ])
    const renters = await this.prisma.renter.findMany({
      where: { accountId, OR: [{ crpKey: { in: requests.map((request) => request.crpKey) } }, { linkedAccountId: { in: requests.map((request) => request.requesterId) } }] },
      select: { crpKey: true, linkedAccountId: true },
    })
    const knownAs = (request: RoomRequest): ReceivedRequest['known'] => {
      if (renters.some((renter) => renter.linkedAccountId === request.requesterId)) return 'linked'
      return renters.some((renter) => renter.crpKey === request.crpKey && renter.linkedAccountId === null) ? 'record' : 'no'
    }
    return {
      requests: requests.map((request) => ({
        ...timeOf(request),
        id: request.id,
        name: request.name,
        crp: request.crp,
        phone: request.phone,
        message: request.message,
        roomId: request.roomId,
        roomName: request.room.name,
        status: request.status as RoomRequestStatus,
        receivedAt: request.createdAt.toISOString(),
        known: knownAs(request),
      })),
      total,
      page,
      size,
    }
  }

  /** The renter, the rentals and the answer: either all of it is stored, or nothing (AC-20 to AC-22, AC-24). */
  async accept(accountId: string, id: string, data: RequestAcceptData): Promise<RentalList> {
    return this.rentals.book(accountId, data, async (tx) => {
      const request = await this.answer(tx, accountId, id, 'accepted')
      return this.renterOf(tx, accountId, request)
    })
  }

  async decline(accountId: string, id: string): Promise<void> {
    await this.answer(this.prisma, accountId, id, 'declined')
  }

  /** Only the first answer counts: the row is held by who writes it first (AC-24). */
  private async answer(tx: Prisma.TransactionClient, accountId: string, id: string, status: Exclude<RoomRequestStatus, 'waiting'>) {
    const [answered] = isUuid(id)
      ? await tx.roomRequest.updateManyAndReturn({ where: { id, accountId, status: 'waiting' }, data: { status, waiting: null, answeredAt: new Date() } })
      : []
    if (answered) return answered
    const exists = isUuid(id) && (await tx.roomRequest.count({ where: { id, accountId } })) > 0
    if (exists) throw new ConflictException({ message: ROOM_MESSAGES.alreadyAnswered })
    throw new NotFoundException({ message: ROOM_MESSAGES.requestNotFound })
  }

  /** The record already linked to who asked, the one with the same CRP, or a new one (AC-20, AC-22). */
  private async renterOf(tx: Prisma.TransactionClient, accountId: string, { requesterId, name, crp, crpKey: key, phone }: RoomRequest) {
    // Two requests of the same person accepted at once would each create the record
    await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${accountId}::uuid FOR NO KEY UPDATE`
    const linked = await tx.renter.findFirst({ where: { accountId, linkedAccountId: requesterId }, select: { id: true } })
    if (linked) return linked.id
    const link = { linkedAccountId: requesterId, linkedAt: new Date(), inviteTokenHash: null, inviteExpiresAt: null }
    const known = await tx.renter.findFirst({ where: { accountId, crpKey: key }, select: { id: true, linkedAccountId: true } })
    if (known?.linkedAccountId) throw new ConflictException({ message: ROOM_MESSAGES.crpOfAnother })
    if (!known) {
      const created = await tx.renter.create({ data: { accountId, name, crp, crpKey: key, phone, ...link }, select: { id: true } }).catch((error: unknown) => {
        if (!isUniqueViolation(error)) throw error
        throw new ConflictException({ message: CLINIC_MESSAGES.crpTaken })
      })
      return created.id
    }
    const { count } = await tx.renter.updateMany({ where: { id: known.id, accountId, linkedAccountId: null }, data: link })
    // An invitation accepted by another account since it was read
    if (count === 0) throw new ConflictException({ message: ROOM_MESSAGES.crpOfAnother })
    return known.id
  }
}

export function timeOf({ weekday, shift, startsOn }: RoomRequest): RequestedTime {
  return { weekday, shift: shift as Shift, startsOn: startsOn.toISOString().slice(0, 10) }
}
