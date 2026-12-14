import { useMutation, useQueryClient } from '@tanstack/react-query'
import { suporteApi } from '@/lib/api'
import { suporteKeys } from '@/hooks/queryKeys'

export function useFechaSuporte() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: suporteApi.fechar,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: suporteKeys.todos() })
    },
  })
}
