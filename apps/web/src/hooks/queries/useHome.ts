import type { Home } from '@favo/shared'
import { useQuery } from '@tanstack/react-query'
import { homeKeys } from '@/hooks/queryKeys'
import { homeApi } from '@/lib/api'

/**
 * Once, when the next session starts and gives place to another. Never at a fixed interval: each call renews the
 * session, and a tab left open would never reach the limit without use (ADR-024). Already past, as when the clock of
 * the computer is ahead or the call failed, it waits for the focus of the window or a save.
 */
function whenNextStarts(home: Home | undefined) {
  const untilStart = home?.next ? new Date(home.next.start).getTime() - Date.now() : 0
  return untilStart > 0 && untilStart + 1_000
}

/** What needs attention now (SPEC-021): the start page, and the menu of the computer on the others. */
export function useHomeQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: homeKeys.all, queryFn: homeApi.get, enabled, refetchInterval: (query) => whenNextStarts(query.state.data) })
}
