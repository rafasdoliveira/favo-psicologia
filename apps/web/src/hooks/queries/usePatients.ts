import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { patientKeys } from '@/hooks/queryKeys'
import { ApiRequestError, patientsApi } from '@/lib/api'

interface Filters {
  search: string
  status: 'active' | 'all'
  size: number
}

/** The list a page at a time; "Mostrar mais" asks for the next (SPEC-004, AC-18). */
export function usePatientsQuery(filters: Filters) {
  return useInfiniteQuery({
    queryKey: patientKeys.list(filters),
    queryFn: ({ pageParam }) => patientsApi.list({ ...filters, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((count, page) => count + page.patients.length, 0)
      return last.patients.length > 0 && loaded < last.total ? last.page + 1 : undefined
    },
  })
}

export function usePatientQuery(id: string) {
  return useQuery({
    queryKey: patientKeys.detail(id),
    queryFn: () => patientsApi.get(id),
    // A patient that is not found stays not found; only a failure of the network or the server is worth retrying
    retry: (failures, error) => !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500) && failures < 2,
  })
}

/** The patients to choose from in a list: the first 100 by the name shown. */
export function usePatientOptions(status: 'active' | 'all') {
  return useQuery({
    queryKey: [...patientKeys.all, 'options', status],
    queryFn: () => patientsApi.list({ search: '', status, page: 1, size: 100 }),
  })
}
