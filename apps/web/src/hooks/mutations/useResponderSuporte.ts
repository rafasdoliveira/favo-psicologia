import { useMutation, useQueryClient } from '@tanstack/react-query'
import { suporteApi } from '@/lib/api'
import { suporteKeys } from '@/hooks/queryKeys'

export function useResponderSuporte() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: suporteApi.responder,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: suporteKeys.todos() })
    },
  })
}
