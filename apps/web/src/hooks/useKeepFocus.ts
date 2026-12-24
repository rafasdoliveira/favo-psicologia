import { useEffect, useRef, type RefObject } from 'react'

/** When a list that was on the screen fails to load another page, its controls leave with the focus: it goes to `target`. */
export function useKeepFocus({ loaded, failed }: { loaded: boolean; failed: boolean }, target: RefObject<HTMLElement>) {
  const wasLoaded = useRef(false)
  useEffect(() => {
    if (loaded) wasLoaded.current = true
    // The focus of what leaves the page goes to the body; one that is elsewhere stays there
    else if (failed && wasLoaded.current && document.activeElement === document.body) target.current?.focus()
  }, [loaded, failed, target])
}
