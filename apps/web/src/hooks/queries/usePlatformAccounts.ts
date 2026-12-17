import { useQuery } from '@tanstack/react-query'
import { platformAccountKeys } from '@/hooks/queryKeys'
import { platformAccountsApi } from '@/lib/api'

export function usePlatformAccountsQuery(query: { page: number; size: number }) {
  return useQuery({ queryKey: platformAccountKeys.list(query), queryFn: () => platformAccountsApi.list(query) })
}
