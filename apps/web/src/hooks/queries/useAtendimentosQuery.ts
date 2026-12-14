import { useQuery } from '@tanstack/react-query'
import { atendimentosApi } from '@/lib/api'
import { atendimentoKeys } from '@/hooks/queryKeys'
import { useAuth } from '@/contexts/AuthContext'
import type { FiltrosAtendimento } from '@/types/atendimento'

export function useAtendimentosQuery(filtros: FiltrosAtendimento = {}) {
  const { usuario } = useAuth()
  return useQuery({
    queryKey: [...atendimentoKeys.list(filtros), usuario?.id],
    queryFn: () => atendimentosApi.listar(filtros),
    enabled: !!usuario,
  })
}
