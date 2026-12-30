import { useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { UNSAFE_NavigationContext as NavigationContext } from 'react-router-dom'

interface Waiting {
  /** The address of the page that asked for it. */
  from: string
  go: () => void
}

/**
 * The page, which stays mounted while a drawer covers it (SPEC-022). A page navigates by itself: a search that was still being
 * typed, a list that now has fewer pages. Covered, that would take the address of the drawer and close it with what was typed
 * in it, so the last of these waits for the drawer to close, and is forgotten if she went to another page.
 *
 * On the context of the router, and not in the hooks that navigate, so that `<Navigate>` and any page to come wait too.
 */
export function PageBehind({ covered, address, children }: Readonly<{ covered: boolean; address: string; children: ReactNode }>) {
  const context = useContext(NavigationContext)
  const now = useRef({ covered, address })
  const waiting = useRef<Waiting | null>(null)
  useLayoutEffect(() => {
    now.current = { covered, address }
  }, [covered, address])

  const value = useMemo(() => {
    const { navigator } = context
    const orWait = (go: () => void) => {
      if (now.current.covered) waiting.current = { from: now.current.address, go }
      else go()
    }
      // oxlint-disable-next-line react/refs -- read when the page navigates, never while it renders
    const navigatorOfThePage: typeof navigator = Object.assign(Object.create(navigator) as typeof navigator, {
      push: (...to: Parameters<typeof navigator.push>) => orWait(() => navigator.push(...to)),
      replace: (...to: Parameters<typeof navigator.replace>) => orWait(() => navigator.replace(...to)),
      go: (delta: number) => orWait(() => navigator.go(delta)),
    })
    return { ...context, navigator: navigatorOfThePage }
  }, [context])

  useEffect(() => {
    if (covered || !waiting.current) return
    const { from, go } = waiting.current
    waiting.current = null
    if (from === address) go()
  }, [covered, address])

  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>
}
