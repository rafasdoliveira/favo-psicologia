import { SHIFTS } from '@favo/shared'
import type { FoundRoom, MyRental, MyRentals, MyRequest, ReceivedRequest, ReceivedRequests, RoomSearch, RoomToRent } from '@favo/shared'

export const found = (changes: Partial<FoundRoom> = {}): FoundRoom => ({
  id: 'r1',
  name: 'Sala 1',
  placeName: 'Espaço Ipê',
  street: 'Rua Exemplo',
  number: '120',
  district: 'Pinheiros',
  hourlyPrice: '45.00',
  shiftPrice: '150.00',
  free: { weekday: 4, shifts: ['morning'] },
  photos: [],
  ...changes,
})

export const search = (changes: Partial<RoomSearch> = {}): RoomSearch => ({ rooms: [found()], total: 1, page: 1, size: 10, elsewhere: null, ...changes })

export const roomToRent = (changes: Partial<RoomToRent> = {}): RoomToRent => ({
  ...found(),
  city: 'São Paulo',
  state: 'SP',
  seats: 3,
  amenities: ['soundproofing'],
  placeAmenities: ['reception', 'wifi', 'accessible_entrance'],
  free: [
    { weekday: 4, shifts: ['morning'] },
    { weekday: 5, shifts: [...SHIFTS] },
  ],
  requested: false,
  phone: null,
  ...changes,
})

export const myRental = (changes: Partial<MyRental> = {}): MyRental => ({
  id: 't1',
  placeName: 'Espaço Ipê',
  roomName: 'Sala 1',
  start: '2026-12-30T17:00:00.000Z',
  end: '2026-12-30T21:00:00.000Z',
  amount: '150.00',
  status: 'scheduled',
  situation: 'upcoming',
  ...changes,
})

export const myRequest = (changes: Partial<MyRequest> = {}): MyRequest => ({
  id: 'p1',
  roomName: 'Sala 1',
  placeName: 'Espaço Ipê',
  weekday: 4,
  shift: 'morning',
  startsOn: '2027-01-07',
  status: 'waiting',
  ...changes,
})

export const mine = (changes: Partial<MyRentals> = {}): MyRentals => ({ requests: [], rentals: [myRental()], total: 1, page: 1, size: 10, ...changes })

export const received = (changes: Partial<ReceivedRequest> = {}): ReceivedRequest => ({
  id: 'p1',
  name: 'Marcos Vidal',
  crp: '06/789012',
  phone: '11912341106',
  message: 'Gostaria de conhecer a sala.',
  roomId: 'r1',
  roomName: 'Sala 1',
  weekday: 4,
  shift: 'morning',
  startsOn: '2027-01-07',
  status: 'waiting',
  receivedAt: '2026-12-29T15:00:00.000Z',
  known: 'no',
  ...changes,
})

export const requests = (...list: ReceivedRequest[]): ReceivedRequests => ({ requests: list, total: list.length, page: 1, size: 10 })
