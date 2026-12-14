import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import type { FiltrosAdmin } from '@/lib/api'

export function useAdminResumoQuery(filtros: Pick<FiltrosAdmin, 'psicologoId' | 'dataInicio' | 'dataFim'> = {}) {
  const { isAdmin } = useAuth()
  return useQuery({
    queryKey: ['admin', 'resumo', filtros],
    queryFn: () => adminApi.resumo(filtros),
    enabled: isAdmin,
  })
}
