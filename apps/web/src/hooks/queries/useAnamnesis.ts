import { useQuery } from '@tanstack/react-query'
import { anamnesisKeys } from '@/hooks/queryKeys'
import { anamnesesApi } from '@/lib/api'
import { CLINICAL_CONTENT } from './clinicalContent'

export function useAnamnesisQuery(patientId: string) {
  return useQuery({
    queryKey: anamnesisKeys.detail(patientId),
    queryFn: () => anamnesesApi.get(patientId),
    ...CLINICAL_CONTENT,
  })
}

export function useAnamnesisVersionsQuery(patientId: string) {
  return useQuery({
    queryKey: anamnesisKeys.versions(patientId),
    queryFn: () => anamnesesApi.versions(patientId),
    ...CLINICAL_CONTENT,
  })
}

export function useAnamnesisVersionQuery(patientId: string, number: string) {
  return useQuery({
    queryKey: anamnesisKeys.version(patientId, number),
    queryFn: () => anamnesesApi.version(patientId, number),
    ...CLINICAL_CONTENT,
  })
}
