import { useQuery } from '@tanstack/react-query'
import { adminAnamneseApi } from '@/lib/api'
import { adminAnamneseKeys } from '@/hooks/queryKeys'

export interface FiltrosAdminAnamnese {
  psicologoId?: string
  paciente?: string
}

export function useAdminAnamnesesQuery(filtros: FiltrosAdminAnamnese = {}) {
  return useQuery({
    queryKey: adminAnamneseKeys.lists(filtros),
    queryFn:  () => adminAnamneseApi.listar(filtros),
  })
}
