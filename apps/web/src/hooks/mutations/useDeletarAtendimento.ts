import { useMutation, useQueryClient } from '@tanstack/react-query'
import { atendimentosApi } from '@/lib/api'
import { atendimentoKeys } from '@/hooks/queryKeys'

export function useDeletarAtendimento() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: atendimentosApi.deletar,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: atendimentoKeys.all })
    },
  })
}
