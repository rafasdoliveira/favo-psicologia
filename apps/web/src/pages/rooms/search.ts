import { SHIFTS } from '@favo/shared'
import type { RoomCity, Shift } from '@favo/shared'

export const ROOMS = '/rooms'
export const MY_RENTALS = '/rooms/rentals'
export const roomPath = (id: string) => `${ROOMS}/${encodeURIComponent(id)}`

/** What is looked for, as the address says it; what is not a choice of the page is left out. */
export function readSearch(params: URLSearchParams) {
  const [weekday, shift] = [params.get('weekday') ?? '', params.get('shift')]
  return {
    city: params.get('city') ?? '',
    state: params.get('state') ?? '',
    neighbourhood: params.get('neighbourhood') || null,
    weekday: /^[1-7]$/.test(weekday) ? Number(weekday) : null,
    shift: SHIFTS.find((one) => one === shift) ?? (null as Shift | null),
  }
}

/** With only one city, it comes chosen (AC-2). */
export function cityOf({ city, state }: { city: string; state: string }, cities: RoomCity[]) {
  if (city && state) return { city, state }
  return cities.length === 1 ? { city: cities[0].city, state: cities[0].state } : null
}
