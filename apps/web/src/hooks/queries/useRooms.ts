import { useQuery } from '@tanstack/react-query'
import { requestKeys, roomKeys } from '@/hooks/queryKeys'
import type { ListPosition } from '@/lib/page-param'
import { roomsApi, type RoomFilters } from '@/lib/rooms-api'
import { keepWhilePaging } from './keepWhilePaging'

/** The cities and neighbourhoods with rooms to rent. */
export function useRoomPlacesQuery() {
  return useQuery({ queryKey: roomKeys.places, queryFn: () => roomsApi.places() })
}

/** Null while no city is chosen: nothing is looked for. */
export function useRoomSearchQuery(filters: RoomFilters | null) {
  return useQuery({
    queryKey: roomKeys.search(filters),
    queryFn: () => roomsApi.search(filters as RoomFilters),
    enabled: filters !== null,
    placeholderData: filters ? keepWhilePaging(filters) : undefined,
  })
}

export function useRoomToRentQuery(id: string) {
  return useQuery({ queryKey: roomKeys.detail(id), queryFn: () => roomsApi.room(id) })
}

export function useMyRentalsQuery(position: ListPosition) {
  return useQuery({ queryKey: roomKeys.mine(position), queryFn: () => roomsApi.mine(position), placeholderData: keepWhilePaging(position) })
}

export function useRentalInviteQuery(token: string) {
  return useQuery({ queryKey: roomKeys.invite(token), queryFn: () => roomsApi.readInvite(token), enabled: token !== '' })
}

/** The requests received by who sublets. */
export function useRequestsQuery(position: ListPosition) {
  return useQuery({ queryKey: requestKeys.list(position), queryFn: () => roomsApi.requests(position), placeholderData: keepWhilePaging(position) })
}
