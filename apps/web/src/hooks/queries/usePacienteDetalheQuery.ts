import { useQuery } from '@tanstack/react-query'
import { pacienteApi, adminPacienteApi } from '@/lib/api'
import { pacienteKeys, adminPacienteKeys } from '@/hooks/queryKeys'

export function usePacienteDetalheQuery(nome: string) {
  return useQuery({
    queryKey: pacienteKeys.detail(nome),
    queryFn:  () => pacienteApi.detalhe(nome),
    enabled:  !!nome,
  })
}

export function useAdminPacienteDetalheQuery(nome: string, psicologoId: string) {
  return useQuery({
    queryKey: adminPacienteKeys.detail(nome, psicologoId),
    queryFn:  () => adminPacienteApi.detalhe(nome, psicologoId),
    enabled:  !!nome && !!psicologoId,
  })
}
