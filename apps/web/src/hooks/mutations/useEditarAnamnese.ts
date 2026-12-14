import { useMutation, useQueryClient } from '@tanstack/react-query'
import { anamneseApi } from '@/lib/api'
import { anamneseKeys, atendimentoKeys } from '@/hooks/queryKeys'
import type { Respostas, AgendamentoDados } from '@/types/anamnese'

export function useEditarAnamnese() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, respostas, agendamento }: { id: string; respostas: Respostas; agendamento?: AgendamentoDados }) =>
      anamneseApi.editar(id, respostas, agendamento),
    onSuccess: (_, { id, agendamento }) => {
      queryClient.invalidateQueries({ queryKey: anamneseKeys.lists() })
      queryClient.invalidateQueries({ queryKey: anamneseKeys.detail(id) })
      if (agendamento?.data && agendamento?.tipoRegistro) {
        queryClient.invalidateQueries({ queryKey: atendimentoKeys.lists() })
        queryClient.invalidateQueries({ queryKey: atendimentoKeys.resumo() })
      }
    },
  })
}
