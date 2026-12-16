import { ApiRequestError } from '@/lib/api'

/**
 * Always read again when a screen opens (a form saves over what it read) and forgotten when it closes.
 * Not read again with the screen open: what is being typed would give place to what another tab saved.
 */
export const CLINICAL_CONTENT = {
  staleTime: 0,
  gcTime: 0,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retry: (failures: number, error: Error) =>
    !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500) && failures < 1,
}
