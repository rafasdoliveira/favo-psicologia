import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ProgressNote, ProgressNoteCorrectionInput, ProgressNoteInput } from '@favo/shared'
import { appointmentKeys, progressNoteKeys } from '@/hooks/queryKeys'
import { progressNotesApi } from '@/lib/api'

/** `previousAppointmentId` is the one the note had, which a correction may take out. */
function useSaveProgressNote<Input>(patientId: string, save: (input: Input) => Promise<ProgressNote>, previousAppointmentId: string | null = null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: save,
    // The text is clinical content: the mutation does not keep it after the screen closes
    gcTime: 0,
    // By default, without a connection it would wait and be sent later, even after she chose to leave without saving
    networkMode: 'always',
    onSuccess: ({ appointmentId }) => {
      void queryClient.invalidateQueries({ queryKey: progressNoteKeys.patient(patientId) })
      // Their pages offer "Ver evoluções" or "Escrever evolução"
      for (const id of new Set([previousAppointmentId, appointmentId])) {
        if (id) void queryClient.invalidateQueries({ queryKey: appointmentKeys.detail(id) })
      }
    },
  })
}

export function useWriteProgressNote(patientId: string) {
  return useSaveProgressNote(patientId, (input: ProgressNoteInput) => progressNotesApi.write(patientId, input))
}

/** The next version of a note (SPEC-012). */
export function useCorrectProgressNote(patientId: string, note: ProgressNote) {
  return useSaveProgressNote(
    patientId,
    (input: ProgressNoteCorrectionInput) => progressNotesApi.correct(patientId, note.id, input),
    note.appointmentId,
  )
}
