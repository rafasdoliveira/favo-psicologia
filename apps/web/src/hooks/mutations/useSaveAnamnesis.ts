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
    onSuccess: (anamnesis) => queryClient.setQueryData(anamnesisKeys.detail(patientId), anamnesis),
  })
}
