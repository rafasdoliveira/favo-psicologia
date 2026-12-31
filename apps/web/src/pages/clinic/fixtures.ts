import type { ClinicHome, Photo, Place, Rental, RentalMonth, Renter, Room } from '@favo/shared'

export const PLACE: Place = {
  name: 'Espaço Ipê',
  zipCode: '04000000',
  number: '300',
  street: 'Rua Ilustração',
  district: 'Vila Mariana',
  city: 'São Paulo',
  state: 'SP',
  amenities: ['reception'],
}

export const room = (changes: Partial<Room> = {}): Room => ({
  id: 'r1',
  name: 'Sala 1',
  seats: 3,
  hourlyPrice: '45.00',
  shiftPrice: '150.00',
  amenities: ['soundproofing'],
  listed: true,
  outOfUse: false,
  photos: [],
  ...changes,
})

export const photo = (changes: Partial<Photo> = {}): Photo => ({ id: 'f1', caption: 'Fachada', small: '/api/photos/f1/small?expires=1', large: '/api/photos/f1/large?expires=1', ...changes })

export const renter = (changes: Partial<Renter> = {}): Renter => ({
  id: 'l1',
  name: 'Bianca Torres',
  crp: '06/234567',
  phone: '11912341101',
  email: 'bianca@exemplo.com',
  access: 'record',
  linkedAt: null,
  inviteUntil: null,
  ...changes,
})

/** Íris in "Sala 3", from 14:00 to 16:00 of 30/12/2026 in Brasília. */
export const rental = (changes: Partial<Rental> = {}): Rental => ({
  id: 't1',
  roomId: 'r3',
  roomName: 'Sala 3',
  renterName: 'Íris Campos',
  start: '2026-12-30T17:00:00.000Z',
  end: '2026-12-30T19:00:00.000Z',
  amount: '90.00',
  situation: 'upcoming',
  charge: 'hour',
  status: 'scheduled',
  paidOn: null,
  seriesId: null,
  revision: 1,
  ...changes,
})

export const month = (changes: Partial<RentalMonth> = {}): RentalMonth => ({
  received: '330.00',
  due: '140.00',
  upcoming: '380.00',
  counts: { received: 3, due: 1, upcoming: 3 },
  rentals: [rental()],
  total: 1,
  page: 1,
  size: 20,
  ...changes,
})

export const clinicHome = (changes: Partial<ClinicHome> = {}): ClinicHome => ({
  today: [rental()],
  rooms: 1,
  month: { received: '2860.00', paid: 21 },
  due: { amount: '420.00', rentals: 3 },
  newRequests: 0,
  ...changes,
})
