import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AnamnesisSaveInput } from '@favo/shared'
import { anamnesisKeys } from '@/hooks/queryKeys'
import { anamnesesApi } from '@/lib/api'

export function useSaveAnamnesis(patientId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AnamnesisSaveInput) => anamnesesApi.save(patientId, input),
    // The answers are clinical content: the mutation does not keep them after the screen closes
    gcTime: 0,
    onSuccess: (anamnesis) => {
      const key = anamnesisKeys.detail(patientId)
      // With the screen already closed, this would keep the answers in memory again
      if (queryClient.getQueryState(key)) queryClient.setQueryData(key, anamnesis)
    },
  })
}
