import { useQuery } from '@tanstack/react-query'
import { platformUsageKeys } from '@/hooks/queryKeys'
import { platformUsageApi } from '@/lib/api'

export function usePlatformUsageQuery() {
  return useQuery({ queryKey: platformUsageKeys.all, queryFn: () => platformUsageApi.get() })
}
