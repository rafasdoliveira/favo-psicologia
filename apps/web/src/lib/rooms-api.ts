import type { MyRentals, PageSize, ReceivedRequests, RentalInvite, RentalList, RequestAcceptInput, RoomPlaces, RoomRequestInput, RoomSearch, RoomToRent, Shift } from '@favo/shared'
import { authorizedJson } from './api'
import type { ListPosition } from './page-param'

export interface RoomFilters {
  city: string
  state: string
  neighbourhood: string | null
  weekday: number | null
  shift: Shift | null
  page: number
  size: PageSize
}

const paged = ({ page, size }: ListPosition) => `page=${page}&size=${size}`
const REQUESTS = '/api/clinic/requests'

/** The search, the own rentals and the invitations of who sees patients, and the requests of who sublets (SPEC-035). */
export const roomsApi = {
  places: () => authorizedJson<RoomPlaces>('/api/rooms/places', 'GET'),
  search: (filters: RoomFilters) => {
    const given = Object.entries(filters).filter(([, value]) => value !== null)
    return authorizedJson<RoomSearch>(`/api/rooms?${new URLSearchParams(given.map(([name, value]) => [name, String(value)]))}`, 'GET')
  },
  room: (id: string) => authorizedJson<RoomToRent>(`/api/rooms/${encodeURIComponent(id)}`, 'GET'),
  ask: (id: string, input: RoomRequestInput) => authorizedJson<{ id: string }>(`/api/rooms/${encodeURIComponent(id)}/requests`, 'POST', input),
  mine: (position: ListPosition) => authorizedJson<MyRentals>(`/api/my-rentals?${paged(position)}`, 'GET'),
  readInvite: (token: string) => authorizedJson<RentalInvite>('/api/rental-invites/read', 'POST', { token }),
  acceptInvite: (token: string) => authorizedJson<void>('/api/rental-invites/accept', 'POST', { token }),
  requests: (position: ListPosition) => authorizedJson<ReceivedRequests>(`${REQUESTS}?${paged(position)}`, 'GET'),
  accept: (id: string, input: RequestAcceptInput) => authorizedJson<RentalList>(`${REQUESTS}/${encodeURIComponent(id)}/accept`, 'POST', input),
  decline: (id: string) => authorizedJson<void>(`${REQUESTS}/${encodeURIComponent(id)}/decline`, 'POST'),
}
