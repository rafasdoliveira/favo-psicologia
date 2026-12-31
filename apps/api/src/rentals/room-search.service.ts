import { Injectable, NotFoundException } from '@nestjs/common'
import { freeDays, freePeriod, ROOM_MESSAGES, samePlace, searchKey } from '@favo/shared'
import type { FoundRoom, FreeDay, RoomPlaces, RoomSearch, RoomPhoto, RoomSearchQuery, RoomToRent } from '@favo/shared'
import { PhotoAddressesService } from '../clinics/photo-addresses.service'
import { PHOTO_ORDER } from '../clinics/photos.service'
import { isUuid } from '../common/uuid'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { inDays } from './rental-response'

const byText = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

/** Nothing of the owner, of the renters or of the rentals but when they are (SPEC-035, AC-11). */
const TO_RENT = {
  id: true,
  accountId: true,
  name: true,
  seats: true,
  hourlyPrice: true,
  shiftPrice: true,
  amenities: true,
  account: { select: { clinicPlace: { select: { name: true, street: true, number: true, district: true, city: true, state: true, amenities: true } } } },
} as const satisfies Prisma.RoomSelect
type StoredRoom = Prisma.RoomGetPayload<{ select: typeof TO_RENT }>

/** The rooms anyone who sees patients may rent; never the ones of who searches (AC-9). */
export const inSearch = (searcherId: string) =>
  ({ listed: true, outOfUse: false, accountId: { not: searcherId }, account: { active: true, subletsRooms: true, clinicPlace: { isNot: null } } }) satisfies Prisma.RoomWhereInput

/** SPEC-035: the rooms to rent in all of Favo, the only place where an account reads what is of another. */
@Injectable()
export class RoomSearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly addresses: PhotoAddressesService,
  ) {}

  async places(accountId: string): Promise<RoomPlaces> {
    const places = await this.prisma.clinicPlace.findMany({
      where: { account: { active: true, subletsRooms: true, rooms: { some: inSearch(accountId) } } },
      select: { city: true, state: true, district: true },
      // Of two spellings of the same place, always the same one is shown
      orderBy: { createdAt: 'asc' },
    })
    const cities = new Map<string, { city: string; state: string; districts: Map<string, string> }>()
    for (const { city, state, district } of places) {
      const key = `${searchKey(city)} ${state}`
      const known = cities.get(key) ?? { city: tidy(city), state, districts: new Map<string, string>() }
      if (!known.districts.has(searchKey(district))) known.districts.set(searchKey(district), tidy(district))
      cities.set(key, known)
    }
    return {
      cities: [...cities.values()]
        .map(({ city, state, districts }) => ({ city, state, neighbourhoods: [...districts.values()].sort(byText.compare) }))
        .sort((a, b) => byText.compare(a.city, b.city) || byText.compare(a.state, b.state)),
    }
  }

  async search(accountId: string, query: RoomSearchQuery): Promise<RoomSearch> {
    const { city, state, neighbourhood, weekday, shift, page, size } = query
    const nothing = { rooms: [], total: 0, page, size, elsewhere: null }
    if (!city || !state) return nothing
    // The spelling is typed by each clinic, so which places are in the city is seen here
    const places = await this.prisma.clinicPlace.findMany({ where: { state, account: { rooms: { some: inSearch(accountId) } } }, select: { accountId: true, city: true } })
    const accounts = places.filter((place) => samePlace(place.city, city)).map((place) => place.accountId)
    if (accounts.length === 0) return nothing

    const stored = await this.prisma.room.findMany({ where: { AND: [inSearch(accountId), { accountId: { in: accounts } }] }, select: TO_RENT })
    const free = await this.freeOf(stored.map(({ id }) => id))
    const inCity = stored
      .map((room) => ({ ...toFound(room), accountId: room.accountId, free: chosenDay(free.get(room.id) ?? [], weekday, shift) }))
      // Without a day or a shift asked for, one that is all taken is shown too (AC-5)
      .filter((room) => room.free !== null || (weekday === null && shift === null))
      .sort((a, b) => byText.compare(a.placeName, b.placeName) || byText.compare(a.name, b.name) || a.id.localeCompare(b.id))
    const found = neighbourhood ? inCity.filter((room) => samePlace(room.district, neighbourhood)) : inCity
    const onPage = found.slice((page - 1) * size, page * size)
    const photos = await this.photosOf(onPage)
    const rooms = onPage.map(({ accountId: owner, ...room }) => ({ ...room, photos: photos(room.id, owner).slice(0, 1) }))
    return { rooms, total: found.length, page, size, elsewhere: neighbourhood && found.length === 0 ? busiest(inCity) : null }
  }

  async room(accountId: string, id: string): Promise<RoomToRent> {
    const room = await this.find(accountId, id)
    const [photos, free, waiting, last] = await Promise.all([
      this.photosOf([room]),
      this.freeOf([id]),
      this.prisma.roomRequest.count({ where: { requesterId: accountId, roomId: id, status: 'waiting' } }),
      this.prisma.roomRequest.findFirst({ where: { requesterId: accountId }, orderBy: { createdAt: 'desc' }, select: { phone: true } }),
    ])
    const place = placeOf(room)
    return {
      ...toFound(room),
      city: tidy(place.city),
      state: place.state,
      seats: room.seats,
      amenities: room.amenities,
      placeAmenities: place.amenities,
      free: free.get(id) ?? [],
      photos: photos(id, room.accountId),
      requested: waiting > 0,
      phone: last?.phone ?? null,
    }
  }

  private async find(accountId: string, id: string) {
    const room = isUuid(id) ? await this.prisma.room.findFirst({ where: { AND: [inSearch(accountId), { id }] }, select: TO_RENT }) : null
    if (!room) throw new NotFoundException({ message: ROOM_MESSAGES.gone })
    return room
  }

  /** Of each room, its photos and then the ones of the place (SPEC-036, AC-11, AC-12). */
  private async photosOf(rooms: { id: string; accountId: string }[]) {
    const stored = await this.prisma.clinicPhoto.findMany({
      where: { OR: [{ roomId: { in: rooms.map(({ id }) => id) } }, { roomId: null, accountId: { in: rooms.map(({ accountId }) => accountId) } }] },
      orderBy: [...PHOTO_ORDER],
    })
    return (id: string, accountId: string): RoomPhoto[] => [
      ...stored.filter((photo) => photo.roomId === id).map((photo) => ({ ...this.addresses.photo(photo), of: 'room' as const })),
      ...stored.filter((photo) => photo.roomId === null && photo.accountId === accountId).map((photo) => ({ ...this.addresses.photo(photo), of: 'place' as const })),
    ]
  }

  private async freeOf(ids: string[]) {
    const { from, to } = freePeriod()
    const rentals = await this.prisma.rental.findMany({
      where: { roomId: { in: ids }, status: 'scheduled', startsAt: inDays(from, to) },
      select: { roomId: true, startsAt: true, endsAt: true },
    })
    const byRoom = new Map<string, { start: Date; end: Date }[]>(ids.map((id) => [id, []]))
    for (const { roomId, startsAt, endsAt } of rentals) byRoom.get(roomId)?.push({ start: startsAt, end: endsAt })
    return new Map([...byRoom].map(([id, times]) => [id, freeDays(times)]))
  }
}

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ')

function placeOf({ account }: StoredRoom) {
  // `inSearch` leaves out an account without a place
  return account.clinicPlace!
}

function toFound(room: StoredRoom): Omit<FoundRoom, 'free' | 'photos'> {
  const { name, street, number, district } = placeOf(room)
  return {
    id: room.id,
    name: room.name,
    placeName: name,
    street,
    number,
    district: tidy(district),
    hourlyPrice: room.hourlyPrice?.toFixed(2) ?? null,
    shiftPrice: room.shiftPrice?.toFixed(2) ?? null,
  }
}

/** The day asked for or, without one, the first with a free shift; null when nothing asked for is free (AC-4, AC-5). */
function chosenDay(free: FreeDay[], weekday: number | null, shift: RoomSearchQuery['shift']) {
  return free.find((day) => (weekday === null || day.weekday === weekday) && (shift === null || day.shifts.includes(shift))) ?? null
}

/** The neighbourhood with the most rooms; between two with the same, the first by the name (AC-7). */
function busiest(rooms: Pick<FoundRoom, 'district'>[]) {
  const counts = new Map<string, { neighbourhood: string; rooms: number }>()
  for (const { district } of rooms) {
    const known = counts.get(searchKey(district)) ?? { neighbourhood: district, rooms: 0 }
    counts.set(searchKey(district), { ...known, rooms: known.rooms + 1 })
  }
  return [...counts.values()].sort((a, b) => b.rooms - a.rooms || byText.compare(a.neighbourhood, b.neighbourhood)).at(0) ?? null
}
