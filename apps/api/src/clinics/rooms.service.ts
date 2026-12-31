import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { CLINIC_MESSAGES, inOrderOfName, searchKey } from '@favo/shared'
import type { Room, RoomData, RoomList } from '@favo/shared'
import { isUniqueViolation } from '../auth/sign-up.service'
import { isUuid } from '../common/uuid'
import type { Room as StoredRoom } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

/** SPEC-033: the rooms an account sublets. Every query is filtered by the account; a room is never deleted (AC-13). */
@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(accountId: string): Promise<RoomList> {
    const [place, rooms] = await Promise.all([this.findPlace(accountId), this.prisma.room.findMany({ where: { accountId } })])
    return { hasPlace: place !== null, rooms: inOrderOfName(rooms.map(toRoom)) }
  }

  async create(accountId: string, data: RoomData): Promise<Room> {
    if (!(await this.findPlace(accountId))) throw new ConflictException({ message: CLINIC_MESSAGES.placeFirst })
    return toRoom(await this.prisma.room.create({ data: { accountId, ...columns(data) } }).catch(nameTaken))
  }

  async update(accountId: string, id: string, data: RoomData): Promise<Room> {
    const room = isUuid(id) ? await this.prisma.room.findFirst({ where: { id, accountId }, select: { id: true } }) : null
    if (!room) throw new NotFoundException({ message: CLINIC_MESSAGES.roomNotFound })
    return toRoom(await this.prisma.room.update({ where: { id, accountId }, data: columns(data) }).catch(nameTaken))
  }

  private findPlace(accountId: string) {
    return this.prisma.clinicPlace.findUnique({ where: { accountId }, select: { accountId: true } })
  }
}

function columns(data: RoomData) {
  return { ...data, nameKey: searchKey(data.name) }
}

function toRoom({ id, name, seats, hourlyPrice, shiftPrice, amenities, listed, outOfUse }: StoredRoom): Room {
  return { id, name, seats, hourlyPrice: hourlyPrice?.toFixed(2) ?? null, shiftPrice: shiftPrice?.toFixed(2) ?? null, amenities, listed, outOfUse }
}

/** The database decides, also between two sent at the same moment (AC-11). */
function nameTaken(error: unknown): never {
  if (!isUniqueViolation(error)) throw error
  throw new ConflictException({ message: CLINIC_MESSAGES.roomNameTaken, fields: { name: CLINIC_MESSAGES.roomNameTaken } })
}
