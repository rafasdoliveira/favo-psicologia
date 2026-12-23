import { useCallback, useLayoutEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { PageSize } from '@favo/shared'
import { readPosition, withPosition, type ListPosition } from '@/lib/page-param'

/**
 * The page and the size of a list in the address (#125), and the ways to change them keeping its filters. A new size
 * opens the first page, since the one she was on may not exist with it. `onMove` runs before every change, with it, e.g. to
 * take away a notice about what leaves the screen.
 */
export function useListPosition(onMove?: (change: Partial<ListPosition>) => void) {
  const [params, setParams] = useSearchParams()
  // Read when moving, so the ways to move stay the same across renders
  const beforeMove = useRef(onMove)
  useLayoutEffect(() => {
    beforeMove.current = onMove
  })

  const move = useCallback(
    (change: Partial<ListPosition>, replace = false) => {
      beforeMove.current?.(change)
      setParams((current) => withPosition(current, { ...readPosition(current), ...change }), { replace })
    },
    [setParams],
  )
  const openPage = useCallback((page: number, replace = false) => move({ page }, replace), [move])
  const openSize = useCallback((size: PageSize) => move({ page: 1, size }), [move])

  return { position: readPosition(params), openPage, openSize }
}
