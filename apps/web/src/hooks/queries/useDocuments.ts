import { useQuery } from '@tanstack/react-query'
import { documentKeys } from '@/hooks/queryKeys'
import { documentsApi } from '@/lib/api'
import { CLINICAL_CONTENT } from './clinicalContent'

/** The psychological documents of a patient, without their text (SPEC-026). */
export function useDocumentsQuery(patientId: string) {
  return useQuery({ queryKey: documentKeys.list(patientId), queryFn: () => documentsApi.list(patientId), ...CLINICAL_CONTENT })
}

export function useDocumentQuery(patientId: string, id: string) {
  return useQuery({ queryKey: documentKeys.detail(patientId, id), queryFn: () => documentsApi.get(patientId, id), ...CLINICAL_CONTENT })
}

/** What a new document is filled in with, from the record and the schedule. */
export function useDocumentDefaultsQuery(patientId: string) {
  return useQuery({ queryKey: documentKeys.defaults(patientId), queryFn: () => documentsApi.defaults(patientId), ...CLINICAL_CONTENT })
}
