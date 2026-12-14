import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { patientKeys } from '@/hooks/queryKeys'
import { patientsApi } from '@/lib/api'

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
  return useQuery({ queryKey: patientKeys.detail(id), queryFn: () => patientsApi.get(id), retry: false })
}
