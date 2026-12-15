import { useQuery } from '@tanstack/react-query'
import { billingKeys } from '@/hooks/queryKeys'
import { billingApi, type BillingFilters, type BillingListFilters } from '@/lib/api'

export function useBillingSummaryQuery(filters: BillingFilters) {
  return useQuery({ queryKey: billingKeys.summary(filters), queryFn: () => billingApi.summary(filters) })
}

export function useBilledAppointmentsQuery(filters: BillingListFilters) {
  return useQuery({ queryKey: billingKeys.list(filters), queryFn: () => billingApi.list(filters) })
}
