import { useQuery } from '@tanstack/react-query'
import type { PlatformTicketListQuery } from '@favo/shared'
import { platformTicketKeys } from '@/hooks/queryKeys'
import { platformTicketsApi } from '@/lib/api'
import { CLINICAL_CONTENT } from './clinicalContent'
import { keepWhilePaging } from './keepWhilePaging'

// As the psychologist's side: a message may carry what she was asked not to write, and reading the ticket again while
// the admin types an answer could take the form away

export function usePlatformTicketsQuery(query: PlatformTicketListQuery, enabled = true) {
  return useQuery({
    queryKey: platformTicketKeys.list(query),
    queryFn: () => platformTicketsApi.list(query),
    enabled,
    placeholderData: keepWhilePaging(query),
    ...CLINICAL_CONTENT,
  })
}

export function usePlatformTicketQuery(id: string) {
  return useQuery({ queryKey: platformTicketKeys.detail(id), queryFn: () => platformTicketsApi.get(id), ...CLINICAL_CONTENT })
}
