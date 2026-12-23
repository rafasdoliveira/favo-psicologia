import { useQuery } from '@tanstack/react-query'
import type { AccountListQuery } from '@favo/shared'
import { platformAccountKeys } from '@/hooks/queryKeys'
import { platformAccountsApi } from '@/lib/api'
import { keepWhilePaging } from './keepWhilePaging'

/** `enabled` is false while the filters in the address are not valid (SPEC-017, AC-11). */
export function usePlatformAccountsQuery(query: AccountListQuery, enabled = true) {
  return useQuery({
    queryKey: platformAccountKeys.list(query),
    queryFn: () => platformAccountsApi.list(query),
    enabled,
    placeholderData: keepWhilePaging(query),
  })
}
