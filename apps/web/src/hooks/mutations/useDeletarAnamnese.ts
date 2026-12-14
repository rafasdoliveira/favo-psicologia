import { useMutation, useQueryClient } from '@tanstack/react-query'
import { anamneseApi } from '@/lib/api'
import { anamneseKeys } from '@/hooks/queryKeys'

export function useDeletarAnamnese() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => anamneseApi.deletar(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: anamneseKeys.lists() })
    },
  })
}
