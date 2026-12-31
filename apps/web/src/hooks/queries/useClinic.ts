import { useQuery } from '@tanstack/react-query'
import { clinicKeys } from '@/hooks/queryKeys'
import { clinicApi } from '@/lib/clinic-api'

export function usePlaceQuery() {
  return useQuery({ queryKey: clinicKeys.place, queryFn: () => clinicApi.place() })
}

export function useRoomsQuery() {
  return useQuery({ queryKey: clinicKeys.rooms, queryFn: () => clinicApi.rooms() })
}

export function useRentersQuery() {
  return useQuery({ queryKey: clinicKeys.renters, queryFn: () => clinicApi.renters() })
}
