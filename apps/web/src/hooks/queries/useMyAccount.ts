import { useQuery } from '@tanstack/react-query'
import { myAccountKeys } from '@/hooks/queryKeys'
import { myAccountApi } from '@/lib/api'

export function useMyAccountQuery() {
  return useQuery({ queryKey: myAccountKeys.all, queryFn: () => myAccountApi.get() })
}
