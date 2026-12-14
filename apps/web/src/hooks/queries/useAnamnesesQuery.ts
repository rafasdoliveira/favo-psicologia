import { useQuery } from '@tanstack/react-query'
import { anamneseApi } from '@/lib/api'
import { anamneseKeys } from '@/hooks/queryKeys'

export function useAnamnesesQuery() {
  return useQuery({
    queryKey: anamneseKeys.lists(),
    queryFn:  () => anamneseApi.listar(),
  })
}
