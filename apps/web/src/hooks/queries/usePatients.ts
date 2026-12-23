import { useQuery } from '@tanstack/react-query'
import { patientKeys } from '@/hooks/queryKeys'
import { ApiRequestError, patientsApi } from '@/lib/api'
import { keepWhilePaging } from './keepWhilePaging'

interface Filters {
  search: string
  status: 'active' | 'all'
  page: number
  size: number
}

/** One page of the list, sorted by the name shown (SPEC-004, AC-18). */
export function usePatientsQuery(filters: Filters) {
  return useQuery({
    queryKey: patientKeys.list(filters),
    queryFn: () => patientsApi.list(filters),
    placeholderData: keepWhilePaging(filters),
  })
}

/** Whether the account has any patient, active or not: tells an empty list of active ones from an account without patients. */
export function useHasPatientsQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...patientKeys.all, 'any'],
    queryFn: async () => (await patientsApi.list({ search: '', status: 'all', page: 1, size: 1 })).total > 0,
    enabled,
    // Forgotten when the list closes: she may register the first patient before coming back
    gcTime: 0,
  })
}

export function usePatientQuery(id: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: patientKeys.detail(id),
    queryFn: () => patientsApi.get(id),
    // A patient that is not found stays not found; only a failure of the network or the server is worth retrying
    retry: (failures, error) => !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500) && failures < 2,
  })
}

/** The patients to choose from in a list: the first 100 by the name shown, of all or of the ones a search finds (#40). */
export function usePatientOptions(status: 'active' | 'all', search = '', enabled = true) {
  return useQuery({
    queryKey: [...patientKeys.options(), status, search],
    queryFn: () => patientsApi.list({ search, status, page: 1, size: 100 }),
    enabled,
  })
}
