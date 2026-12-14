import { useMutation, useQueryClient } from '@tanstack/react-query'
import { evolucaoApi } from '@/lib/api'
import { evolucaoKeys } from '@/hooks/queryKeys'

export function useCriarEvolucao(paciente: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ dataHora, descricao }: { dataHora: string; descricao: string }) =>
      evolucaoApi.criar(paciente, dataHora, descricao),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: evolucaoKeys.list(paciente) })
    },
  })
}
