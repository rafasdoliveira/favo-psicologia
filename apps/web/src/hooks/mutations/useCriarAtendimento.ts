import { useMutation, useQueryClient } from '@tanstack/react-query'
import { atendimentosApi } from '@/lib/api'
import { atendimentoKeys } from '@/hooks/queryKeys'

export function useCriarAtendimento() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: atendimentosApi.criar,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: atendimentoKeys.all })
    },
  })
}
