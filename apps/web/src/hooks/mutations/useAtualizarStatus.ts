import { useMutation, useQueryClient } from '@tanstack/react-query'
import { atendimentosApi } from '@/lib/api'
import { atendimentoKeys } from '@/hooks/queryKeys'

export function useAtualizarStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: atendimentosApi.atualizarStatus,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: atendimentoKeys.all })
    },
  })
}
