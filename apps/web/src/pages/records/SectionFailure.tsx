import type { UseQueryResult } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/AuthLayout'
import { ApiRequestError } from '@/lib/api'
import { LoadFailure } from '@/components/LoadFailure'

/**
 * Why a part of the record is not on the screen: refused to who does not follow the patient, or not loaded. `onRetry` is where
 * the focus goes, since the button leaves the screen.
 */
export function SectionFailure({ query, onRetry }: Readonly<{ query: UseQueryResult<unknown>; onRetry?: () => void }>) {
  if (!query.error) return null
  if (query.error instanceof ApiRequestError && query.error.status === 403) return <FormAlert>{query.error.message}</FormAlert>
  const retry = () => {
    onRetry?.()
    void query.refetch()
  }
  return <LoadFailure onRetry={retry} />
}
