import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Anamnesis, AnamnesisCorrectionInput, AnamnesisSaveInput } from '@favo/shared'
import { anamnesisKeys } from '@/hooks/queryKeys'
import { anamnesesApi } from '@/lib/api'

function useAnamnesisMutation<Input>(patientId: string, send: (patientId: string, input: Input) => Promise<Anamnesis>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Input) => send(patientId, input),
    // The answers are clinical content: the mutation does not keep them after the screen closes
    gcTime: 0,
    onSuccess: (anamnesis) => {
      const key = anamnesisKeys.detail(patientId)
      // With the screen already closed, this would keep the answers in memory again
      if (queryClient.getQueryState(key)) queryClient.setQueryData(key, anamnesis)
      // A history already on the screen does not have the version just created
      void queryClient.invalidateQueries({ queryKey: anamnesisKeys.versions(patientId) })
    },
  })
}

export function useSaveAnamnesis(patientId: string) {
  return useAnamnesisMutation<AnamnesisSaveInput>(patientId, anamnesesApi.save)
}

/** The next version of a finished anamnesis (SPEC-010). */
export function useCorrectAnamnesis(patientId: string) {
  return useAnamnesisMutation<AnamnesisCorrectionInput>(patientId, anamnesesApi.correct)
}
