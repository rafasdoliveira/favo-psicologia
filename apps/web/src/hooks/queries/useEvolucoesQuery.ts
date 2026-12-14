import { useQuery } from '@tanstack/react-query'
import { evolucaoApi } from '@/lib/api'
import { evolucaoKeys } from '@/hooks/queryKeys'

export function useEvolucoesQuery(paciente: string) {
  return useQuery({
    queryKey: evolucaoKeys.list(paciente),
    queryFn:  () => evolucaoApi.listar(paciente),
    enabled:  !!paciente,
  })
}
