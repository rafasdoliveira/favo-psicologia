import { useMutation, useQueryClient } from '@tanstack/react-query'
import { evolucaoApi } from '@/lib/api'
import { evolucaoKeys } from '@/hooks/queryKeys'

export function useDeletarEvolucao(paciente: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => evolucaoApi.deletar(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: evolucaoKeys.list(paciente) })
    },
  })
}
