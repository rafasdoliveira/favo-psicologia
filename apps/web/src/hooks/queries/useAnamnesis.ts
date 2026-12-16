import { useQuery } from '@tanstack/react-query'
import { anamnesisKeys } from '@/hooks/queryKeys'
import { anamnesesApi, ApiRequestError } from '@/lib/api'

/**
 * Always read again when a screen opens (the form saves over the revision it read) and forgotten when it closes.
 * Not read again with the screen open: the answers being typed would give place to the ones of another tab.
 */
export function useAnamnesisQuery(patientId: string) {
  return useQuery({
    queryKey: anamnesisKeys.detail(patientId),
    queryFn: () => anamnesesApi.get(patientId),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failures, error) => !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500) && failures < 1,
  })
}
