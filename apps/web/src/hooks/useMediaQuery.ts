import { useCallback, useSyncExternalStore } from 'react'

/** Whether the screen matches `query`; false where there are no media queries, as in jsdom, so the phone layout is the default. */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia?.(query)
      list?.addEventListener('change', onChange)
      return () => list?.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false)
}

/** A computer: from this width the lists are tables and the menu is at the side (SPEC-020). */
export function useWideScreen() {
  return useMediaQuery('(min-width: 1024px)')
}
