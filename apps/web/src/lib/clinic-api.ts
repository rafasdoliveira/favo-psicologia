import type { Photo, PlaceInput, PlaceResponse, RenterInput, RenterList, RenterSaved, Room, RoomInput, RoomList } from '@favo/shared'
import { authorizedJson, authorizedUpload } from './api'

/** The place, the rooms and the renters of who sublets (SPEC-033). */
export const clinicApi = {
  place: () => authorizedJson<PlaceResponse>('/api/clinic/place', 'GET'),
  savePlace: (input: PlaceInput) => authorizedJson<PlaceResponse>('/api/clinic/place', 'PUT', input),
  /** One photo of the place or, with a room, of it (SPEC-036). */
  addPhoto: (roomId: string | null, file: File, caption: string) => {
    const body = new FormData()
    // Before the file, which the API reads as it arrives
    body.append('caption', caption)
    body.append('file', file)
    return authorizedUpload<Photo>(roomId ? `/api/clinic/rooms/${encodeURIComponent(roomId)}/photos` : '/api/clinic/place/photos', body)
  },
  renamePhoto: (id: string, caption: string) => authorizedJson<Photo>(`/api/clinic/photos/${encodeURIComponent(id)}`, 'PUT', { caption }),
  removePhoto: (id: string) => authorizedJson<unknown>(`/api/clinic/photos/${encodeURIComponent(id)}`, 'DELETE'),
  rooms: () => authorizedJson<RoomList>('/api/clinic/rooms', 'GET'),
  createRoom: (input: RoomInput) => authorizedJson<Room>('/api/clinic/rooms', 'POST', input),
  updateRoom: (id: string, input: RoomInput) => authorizedJson<Room>(`/api/clinic/rooms/${encodeURIComponent(id)}`, 'PUT', input),
  renters: () => authorizedJson<RenterList>('/api/clinic/renters', 'GET'),
  createRenter: (input: RenterInput) => authorizedJson<RenterSaved>('/api/clinic/renters', 'POST', input),
  updateRenter: (id: string, input: RenterInput) => authorizedJson<RenterSaved>(`/api/clinic/renters/${encodeURIComponent(id)}`, 'PUT', input),
}
