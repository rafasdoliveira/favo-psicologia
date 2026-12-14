import { useQuery } from '@tanstack/react-query'
import { pacienteApi } from '@/lib/api'
import { pacienteKeys } from '@/hooks/queryKeys'

export function usePacientesQuery() {
  return useQuery({
    queryKey: pacienteKeys.lists(),
    queryFn:  () => pacienteApi.listar(),
  })
}
