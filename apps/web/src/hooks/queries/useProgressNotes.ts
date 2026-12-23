import { useQuery } from '@tanstack/react-query'
import { progressNoteKeys } from '@/hooks/queryKeys'
import { appointmentsApi, progressNotesApi } from '@/lib/api'
import { CLINICAL_CONTENT } from './clinicalContent'
import { keepWhilePaging } from './keepWhilePaging'

export function useProgressNotesQuery(patientId: string, query: { page: number; size: number }, enabled = true) {
  return useQuery({
    queryKey: progressNoteKeys.list(patientId, query),
    queryFn: () => progressNotesApi.list(patientId, query),
    enabled,
    ...CLINICAL_CONTENT,
  })
}

/** The list with its pages; the summary, whose queries are of one note each, never shows the note of another page. */
export function useProgressNotePagesQuery(patientId: string, query: { page: number; size: number }) {
  return useQuery({
    queryKey: progressNoteKeys.list(patientId, query),
    queryFn: () => progressNotesApi.list(patientId, query),
    placeholderData: keepWhilePaging(query),
    ...CLINICAL_CONTENT,
  })
}

export function useProgressNoteQuery(patientId: string, noteId: string) {
  return useQuery({
    queryKey: progressNoteKeys.note(patientId, noteId),
    queryFn: () => progressNotesApi.get(patientId, noteId),
    ...CLINICAL_CONTENT,
  })
}

export function useProgressNoteVersionsQuery(patientId: string, noteId: string) {
  return useQuery({
    queryKey: progressNoteKeys.versions(patientId, noteId),
    queryFn: () => progressNotesApi.versions(patientId, noteId),
    ...CLINICAL_CONTENT,
  })
}

/** The sessions a note can be linked to. */
export function useLinkableAppointmentsQuery(patientId: string) {
  return useQuery({
    queryKey: progressNoteKeys.appointments(patientId),
    queryFn: () => progressNotesApi.appointments(patientId),
    ...CLINICAL_CONTENT,
  })
}

/**
 * The appointment a new note comes from, or the one a note has, when there is one. Apart from the one of its page,
 * which is read again when she comes back to the tab: here that would change, or take away, the form being filled in.
 */
export function useAppointmentOfNoteQuery(id: string) {
  return useQuery({
    queryKey: progressNoteKeys.appointment(id),
    queryFn: () => appointmentsApi.get(id),
    enabled: id !== '',
    ...CLINICAL_CONTENT,
  })
}
