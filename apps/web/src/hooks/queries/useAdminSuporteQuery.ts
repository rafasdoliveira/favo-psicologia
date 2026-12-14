import { useQuery } from '@tanstack/react-query'
import { suporteApi } from '@/lib/api'
import { suporteKeys } from '@/hooks/queryKeys'
import { useAuth } from '@/contexts/AuthContext'

export function useAdminSuporteQuery() {
  const { user } = useAuth()
  return useQuery({
    queryKey: suporteKeys.todos(),
    queryFn: suporteApi.listarTodos,
    enabled: !!user,
  })
}
