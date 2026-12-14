import { useMutation, useQueryClient } from '@tanstack/react-query'
import { usuariosApi } from '@/lib/api'
import type { CriarUsuarioInput } from '@/types/usuario'

export function useEditarUsuario() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, dados }: { id: string; dados: Partial<Omit<CriarUsuarioInput, 'senha'>> }) =>
      usuariosApi.editar(id, dados),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['usuarios'] }) },
  })
}
