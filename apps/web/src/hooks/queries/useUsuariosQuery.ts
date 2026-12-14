import { useQuery } from '@tanstack/react-query'
import { usuariosApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'

export function useUsuariosQuery() {
  const { isAdmin } = useAuth()
  return useQuery({
    queryKey: ['usuarios'],
    queryFn: usuariosApi.listar,
    enabled: isAdmin,
  })
}
