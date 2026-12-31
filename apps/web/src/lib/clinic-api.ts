import type { PlaceInput, PlaceResponse, RenterInput, RenterList, RenterSaved, Room, RoomInput, RoomList } from '@favo/shared'
import { authorizedJson } from './api'

/** The place, the rooms and the renters of who sublets (SPEC-033). */
export const clinicApi = {
  place: () => authorizedJson<PlaceResponse>('/api/clinic/place', 'GET'),
  savePlace: (input: PlaceInput) => authorizedJson<PlaceResponse>('/api/clinic/place', 'PUT', input),
  rooms: () => authorizedJson<RoomList>('/api/clinic/rooms', 'GET'),
  createRoom: (input: RoomInput) => authorizedJson<Room>('/api/clinic/rooms', 'POST', input),
  updateRoom: (id: string, input: RoomInput) => authorizedJson<Room>(`/api/clinic/rooms/${encodeURIComponent(id)}`, 'PUT', input),
  renters: () => authorizedJson<RenterList>('/api/clinic/renters', 'GET'),
  createRenter: (input: RenterInput) => authorizedJson<RenterSaved>('/api/clinic/renters', 'POST', input),
  updateRenter: (id: string, input: RenterInput) => authorizedJson<RenterSaved>(`/api/clinic/renters/${encodeURIComponent(id)}`, 'PUT', input),
}
