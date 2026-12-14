import { useMutation, useQueryClient } from '@tanstack/react-query'
import { suporteApi } from '@/lib/api'
import { suporteKeys } from '@/hooks/queryKeys'

export function useEnviarSuporte() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: suporteApi.enviar,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: suporteKeys.meus() })
    },
  })
}
