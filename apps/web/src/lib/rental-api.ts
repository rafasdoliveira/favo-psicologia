import type { ChangeScope, ClinicHome, Rental, RentalChanged, RentalChangeInput, RentalInput, RentalList, RentalMonth } from '@favo/shared'
import { authorizedJson } from './api'

export interface RentalMonthFilters {
  month: string
  page: number
  size: number
}

const RENTALS = '/api/clinic/rentals'
const one = (id: string, action = '') => `${RENTALS}/${encodeURIComponent(id)}${action}`

/** The rentals of who sublets, and what is paid (SPEC-034). */
export const rentalApi = {
  day: (date: string) => authorizedJson<RentalList>(`${RENTALS}?date=${date}`, 'GET'),
  get: (id: string) => authorizedJson<Rental>(one(id), 'GET'),
  create: (input: RentalInput) => authorizedJson<RentalList>(RENTALS, 'POST', input),
  change: (id: string, input: RentalChangeInput) => authorizedJson<RentalChanged>(one(id), 'PUT', input),
  cancel: (id: string, scope: ChangeScope) => authorizedJson<RentalChanged>(one(id, '/cancel'), 'POST', { scope }),
  pay: (id: string) => authorizedJson<Rental>(one(id, '/payment'), 'PUT'),
  undoPayment: (id: string) => authorizedJson<Rental>(one(id, '/payment'), 'DELETE'),
  month: ({ month, page, size }: RentalMonthFilters) => authorizedJson<RentalMonth>(`/api/clinic/payments?month=${month}&page=${page}&size=${size}`, 'GET'),
  home: () => authorizedJson<ClinicHome>('/api/clinic/home', 'GET'),
}
