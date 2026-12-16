import { useQuery } from '@tanstack/react-query'
import { anamnesisKeys } from '@/hooks/queryKeys'
import { anamnesesApi, ApiRequestError } from '@/lib/api'

/**
 * Always read again when a screen opens (the form saves over the revision it read) and forgotten when it closes.
 * Not read again with the screen open: the answers being typed would give place to the ones of another tab.
 */
const CLINICAL_CONTENT = {
  staleTime: 0,
  gcTime: 0,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retry: (failures: number, error: Error) =>
    !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500) && failures < 1,
}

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
