import { useQuery } from '@tanstack/react-query'
import { atendimentosApi } from '@/lib/api'
import { atendimentoKeys } from '@/hooks/queryKeys'
import { useAuth } from '@/contexts/AuthContext'

export function useResumoQuery() {
  const { usuario } = useAuth()
  return useQuery({
    queryKey: [...atendimentoKeys.resumo(), usuario?.id],
    queryFn: atendimentosApi.resumo,
    enabled: !!usuario,
  })
}
