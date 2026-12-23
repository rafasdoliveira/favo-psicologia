import { useQuery } from '@tanstack/react-query'
import { supportKeys } from '@/hooks/queryKeys'
import { supportTicketsApi } from '@/lib/api'
import { CLINICAL_CONTENT } from './clinicalContent'
import { keepWhilePaging } from './keepWhilePaging'

// As the clinical record: a message may carry what she was asked not to write, and reading the ticket again while she
// types a reply could close the form over the text

export function useSupportTicketsQuery(query: { page: number; size: number }) {
  return useQuery({
    queryKey: supportKeys.list(query),
    queryFn: () => supportTicketsApi.list(query),
    placeholderData: keepWhilePaging(query),
    ...CLINICAL_CONTENT,
  })
}

export function useSupportTicketQuery(id: string) {
  return useQuery({ queryKey: supportKeys.detail(id), queryFn: () => supportTicketsApi.get(id), ...CLINICAL_CONTENT })
}
