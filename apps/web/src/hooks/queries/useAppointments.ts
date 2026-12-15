import { useQuery } from '@tanstack/react-query'
import type { AppointmentListQuery } from '@favo/shared'
import { appointmentKeys } from '@/hooks/queryKeys'
import { ApiRequestError, appointmentsApi } from '@/lib/api'

export function useAppointmentsQuery(query: AppointmentListQuery) {
  return useQuery({ queryKey: appointmentKeys.list(query), queryFn: () => appointmentsApi.list(query) })
}

export function useAppointmentQuery(id: string) {
  return useQuery({
    queryKey: appointmentKeys.detail(id),
    queryFn: () => appointmentsApi.get(id),
    // An appointment that is not found stays not found; only a failure of the network or the server is worth retrying
    retry: (failures, error) => !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500) && failures < 2,
  })
}
