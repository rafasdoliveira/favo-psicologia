import { useMutation, useQueryClient } from '@tanstack/react-query'
import { usuariosApi } from '@/lib/api'

export function useCriarUsuario() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: usuariosApi.criar,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['usuarios'] }) },
  })
}
