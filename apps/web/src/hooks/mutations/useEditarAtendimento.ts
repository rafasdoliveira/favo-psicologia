import { useMutation, useQueryClient } from '@tanstack/react-query'
import { atendimentosApi } from '@/lib/api'
import { atendimentoKeys } from '@/hooks/queryKeys'

export function useEditarAtendimento() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: atendimentosApi.editar,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: atendimentoKeys.all })
    },
  })
}
