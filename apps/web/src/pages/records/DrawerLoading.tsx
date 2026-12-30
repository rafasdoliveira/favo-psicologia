import type { UseQueryResult } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { ApiRequestError } from '@/lib/api'

/** While what the form of a drawer needs is not read, or why it could not be; the way out is the drawer's own. */
export function DrawerLoading({ queries }: Readonly<{ queries: UseQueryResult<unknown>[] }>) {
  const failed = queries.filter((query) => query.isError)
  if (failed.length === 0) return <p className="text-sm text-muted">Carregando...</p>
  const refusal = failed.map((query) => query.error).find((error) => error instanceof ApiRequestError && [403, 404].includes(error.status))
  return refusal ? <FormAlert>{refusal.message}</FormAlert> : <LoadFailure onRetry={() => failed.forEach((query) => void query.refetch())} />
}
