import type { Home } from '@favo/shared'
import { useQuery } from '@tanstack/react-query'
import { homeKeys } from '@/hooks/queryKeys'
import { homeApi } from '@/lib/api'

const REFRESH_MS = 5 * 60_000

/** Until the next session starts, when there is another one to show, and at most the usual time. */
function untilNextChange(home: Home | undefined) {
  if (!home?.next) return REFRESH_MS
  const untilStart = new Date(home.next.start).getTime() - Date.now()
  return Math.min(REFRESH_MS, Math.max(untilStart, 0) + 1_000)
}

/** What needs attention now (SPEC-021): the start page, and the menu of the computer on the others. */
export function useHomeQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: homeKeys.all, queryFn: homeApi.get, enabled, refetchInterval: (query) => untilNextChange(query.state.data) })
}
