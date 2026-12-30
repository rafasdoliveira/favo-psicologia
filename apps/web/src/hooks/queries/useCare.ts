import { useQuery } from '@tanstack/react-query'
import { careKeys } from '@/hooks/queryKeys'
import { careApi } from '@/lib/api'
import { CLINICAL_CONTENT } from './clinicalContent'

/** The care of a patient, from the contract to the closing (SPEC-025). */
export function useCareQuery(patientId: string) {
  return useQuery({ queryKey: careKeys.patient(patientId), queryFn: () => careApi.get(patientId), ...CLINICAL_CONTENT })
}
