import { useQuery } from '@tanstack/react-query'
import { atendimentosApi } from '@/lib/api'
import { atendimentoKeys } from '@/hooks/queryKeys'
import { useAuth } from '@/contexts/AuthContext'

export function useResumoQuery() {
  const { user } = useAuth()
  return useQuery({
    queryKey: [...atendimentoKeys.resumo(), user?.id],
    queryFn: atendimentosApi.resumo,
    enabled: !!user,
  })
}
