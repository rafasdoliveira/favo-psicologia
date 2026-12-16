import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ProgressNoteInput } from '@favo/shared'
import { appointmentKeys, progressNoteKeys } from '@/hooks/queryKeys'
import { progressNotesApi } from '@/lib/api'

export function useWriteProgressNote(patientId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ProgressNoteInput) => progressNotesApi.write(patientId, input),
    // The text is clinical content: the mutation does not keep it after the screen closes
    gcTime: 0,
    onSuccess: ({ appointmentId }) => {
      void queryClient.invalidateQueries({ queryKey: progressNoteKeys.patient(patientId) })
      // Its page offers "Ver evoluções" from now on
      if (appointmentId) void queryClient.invalidateQueries({ queryKey: appointmentKeys.detail(appointmentId) })
    },
  })
}
