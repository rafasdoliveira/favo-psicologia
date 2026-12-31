import { useLayoutEffect, useRef } from 'react'
import { giveFocusBack } from '@/lib/give-focus-back'

/** For a control that leaves the page once it did its part: with the focus on it, the title of the page takes it. */
export function useFocusWhenGone<Control extends HTMLElement>() {
  const ref = useRef<Control>(null)
  useLayoutEffect(() => {
    const control = ref.current
    return () => {
      // Read before it is taken out, which leaves the focus nowhere
      if (control && document.activeElement === control) queueMicrotask(() => giveFocusBack(null))
    }
  }, [])
  return ref
}
