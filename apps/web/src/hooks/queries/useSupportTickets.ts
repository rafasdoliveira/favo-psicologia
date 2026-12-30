import { useQuery } from '@tanstack/react-query'
import type { SupportTicketListQuery } from '@favo/shared'
import { supportKeys } from '@/hooks/queryKeys'
import { supportTicketsApi } from '@/lib/api'
import { CLINICAL_CONTENT } from './clinicalContent'
import { keepWhilePaging } from './keepWhilePaging'

// As the clinical record: a message may carry what she was asked not to write, and reading the ticket again while she
// types a reply could close the form over the text

export function useSupportTicketsQuery(query: SupportTicketListQuery, enabled = true) {
  return useQuery({
    queryKey: supportKeys.list(query),
    queryFn: () => supportTicketsApi.list(query),
    enabled,
    placeholderData: keepWhilePaging(query),
    ...CLINICAL_CONTENT,
  })
}

export function useSupportTicketQuery(id: string) {
  return useQuery({ queryKey: supportKeys.detail(id), queryFn: () => supportTicketsApi.get(id), ...CLINICAL_CONTENT })
}

/** The closed ticket of this code, to link a new one to it: null when none of hers has it (SPEC-024, AC-18). */
export function useClosedTicketQuery(code: string | null) {
  const query = { search: code ?? '', status: 'closed', page: 1, size: 10 } as const
  return useQuery({
    queryKey: supportKeys.list(query),
    queryFn: () => supportTicketsApi.list(query),
    enabled: code !== null,
    select: ({ tickets }) => tickets.find((ticket) => ticket.code === code) ?? null,
    ...CLINICAL_CONTENT,
  })
}
