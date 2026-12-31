import type { Place, Renter, Room } from '@favo/shared'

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
  ...changes,
})

export const renter = (changes: Partial<Renter> = {}): Renter => ({
  id: 'l1',
  name: 'Bianca Torres',
  crp: '06/234567',
  phone: '11912341101',
  email: 'bianca@exemplo.com',
  ...changes,
})
