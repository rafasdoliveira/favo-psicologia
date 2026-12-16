import { useQuery } from '@tanstack/react-query'
import { progressNoteKeys } from '@/hooks/queryKeys'
import { appointmentsApi, progressNotesApi } from '@/lib/api'
import { CLINICAL_CONTENT } from './clinicalContent'

export function useProgressNotesQuery(patientId: string, query: { page: number; size: number }) {
  return useQuery({
    queryKey: progressNoteKeys.list(patientId, query),
    queryFn: () => progressNotesApi.list(patientId, query),
    ...CLINICAL_CONTENT,
  })
}

/** The sessions a new note can be linked to. */
export function useLinkableAppointmentsQuery(patientId: string) {
  return useQuery({
    queryKey: progressNoteKeys.appointments(patientId),
    queryFn: () => progressNotesApi.appointments(patientId),
    ...CLINICAL_CONTENT,
  })
}

/**
 * The appointment a new note comes from, when there is one. Apart from the one of its page, which is read again when
 * she comes back to the tab: here that would change, or take away, the form being filled in.
 */
export function useAppointmentOfNoteQuery(id: string) {
  return useQuery({
    queryKey: progressNoteKeys.appointment(id),
    queryFn: () => appointmentsApi.get(id),
    enabled: id !== '',
    ...CLINICAL_CONTENT,
  })
}
