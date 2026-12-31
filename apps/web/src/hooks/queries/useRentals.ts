import { useQuery } from '@tanstack/react-query'
import { rentalKeys } from '@/hooks/queryKeys'
import { rentalApi, type RentalMonthFilters } from '@/lib/rental-api'
import { keepWhilePaging } from './keepWhilePaging'

/** The occupation of one day. */
export function useRentalsQuery(date: string) {
  return useQuery({ queryKey: rentalKeys.day(date), queryFn: () => rentalApi.day(date) })
}

export function useRentalQuery(id: string) {
  return useQuery({ queryKey: rentalKeys.detail(id), queryFn: () => rentalApi.get(id) })
}

export function useRentalMonthQuery(filters: RentalMonthFilters) {
  return useQuery({ queryKey: rentalKeys.month(filters), queryFn: () => rentalApi.month(filters), placeholderData: keepWhilePaging(filters) })
}

export function useClinicHomeQuery() {
  return useQuery({ queryKey: rentalKeys.home, queryFn: () => rentalApi.home() })
}
