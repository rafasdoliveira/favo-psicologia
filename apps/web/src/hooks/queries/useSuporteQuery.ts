import { useQuery } from '@tanstack/react-query'
import { suporteApi } from '@/lib/api'
import { suporteKeys } from '@/hooks/queryKeys'
import { useAuth } from '@/contexts/AuthContext'

export function useSuporteQuery() {
  const { user } = useAuth()
  return useQuery({
    queryKey: suporteKeys.meus(),
    queryFn: suporteApi.listarMeus,
    enabled: !!user,
  })
}
