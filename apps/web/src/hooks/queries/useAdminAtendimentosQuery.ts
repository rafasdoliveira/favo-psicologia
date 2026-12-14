import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import type { FiltrosAdmin } from '@/lib/api'

export function useAdminAtendimentosQuery(filtros: FiltrosAdmin = {}) {
  const { isAdmin } = useAuth()
  return useQuery({
    queryKey: ['admin', 'atendimentos', filtros],
    queryFn: () => adminApi.listar(filtros),
    enabled: isAdmin,
  })
}
