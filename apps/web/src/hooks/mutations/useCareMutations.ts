import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { ClosingInput, ContractInput, GoalsInput, ReferralInput } from '@favo/shared'
import { appointmentKeys, careKeys, patientKeys } from '@/hooks/queryKeys'
import { careApi } from '@/lib/api'

function useSaveCare<Input, Saved>(patientId: string, save: (input: Input) => Promise<Saved>, alsoChanged: QueryKey[] = []) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: save,
    // Clinical content: the mutation does not keep it after the screen closes
    gcTime: 0,
    // Waited for: the page of the care opens with what was just saved
    onSuccess: () => Promise.all([careKeys.patient(patientId), ...alsoChanged].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
}

export function useSaveContract(patientId: string) {
  return useSaveCare(patientId, (input: ContractInput) => careApi.saveContract(patientId, input))
}

export function useSaveGoals(patientId: string) {
  return useSaveCare(patientId, (input: GoalsInput) => careApi.saveGoals(patientId, input))
}

export function useRefer(patientId: string) {
  return useSaveCare(patientId, (input: ReferralInput) => careApi.refer(patientId, input))
}

/** The patient leaves the active ones and the sessions to come may be cancelled. */
export function useCloseCare(patientId: string) {
  return useSaveCare(patientId, (input: ClosingInput) => careApi.close(patientId, input), [patientKeys.all, appointmentKeys.all])
}

export function useResumeCare(patientId: string) {
  return useSaveCare<void, unknown>(patientId, () => careApi.resume(patientId), [patientKeys.all])
}
