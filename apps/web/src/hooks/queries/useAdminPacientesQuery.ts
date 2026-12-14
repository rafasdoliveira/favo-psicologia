import { useQuery } from '@tanstack/react-query'
import { adminPacienteApi } from '@/lib/api'
import { adminPacienteKeys } from '@/hooks/queryKeys'

export interface FiltrosAdminPaciente {
  psicologoId?: string
  paciente?: string
}

export function useAdminPacientesQuery(filtros: FiltrosAdminPaciente = {}) {
  return useQuery({
    queryKey: adminPacienteKeys.lists(filtros),
    queryFn:  () => adminPacienteApi.listar(filtros),
  })
}
