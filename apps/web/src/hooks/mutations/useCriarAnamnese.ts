import { useMutation, useQueryClient } from '@tanstack/react-query'
import { anamneseApi } from '@/lib/api'
import { anamneseKeys, atendimentoKeys } from '@/hooks/queryKeys'
import type { Respostas, AgendamentoDados } from '@/types/anamnese'

export function useCriarAnamnese() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      respostas,
      tipo,
      agendamento,
    }: {
      respostas: Respostas
      tipo?: string
      agendamento?: AgendamentoDados
    }) => anamneseApi.criar(respostas, tipo, agendamento),
    onSuccess: (_, { agendamento }) => {
      queryClient.invalidateQueries({ queryKey: anamneseKeys.lists() })
      if (agendamento?.data && agendamento?.tipoRegistro) {
        queryClient.invalidateQueries({ queryKey: atendimentoKeys.lists() })
        queryClient.invalidateQueries({ queryKey: atendimentoKeys.resumo() })
      }
    },
  })
}
