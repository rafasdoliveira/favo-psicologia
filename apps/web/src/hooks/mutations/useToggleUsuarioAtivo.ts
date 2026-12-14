import { useMutation, useQueryClient } from '@tanstack/react-query'
import { usuariosApi } from '@/lib/api'

export function useToggleUsuarioAtivo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) =>
      usuariosApi.toggleAtivo(id, ativo),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['usuarios'] }) },
  })
}
