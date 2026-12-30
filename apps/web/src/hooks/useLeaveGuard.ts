import { useRef, useState } from 'react'
import type { LeaveTexts } from './useUnsavedChanges'

interface LeaveGuard {
  /** While something typed would be lost, closing asks first, in these words. */
  unsaved?: LeaveTexts | null
  /** While what was sent is on its way, nothing closes the window. */
  busy?: boolean
  close: () => void
}

/** The ways out of a window over the page (dialog or drawer): each one asks before losing what was typed. */
export function useLeaveGuard({ unsaved, busy = false, close }: LeaveGuard) {
  const [asking, setAsking] = useState(false)
  // Where she was when the question came, to go back there if she stays
  const before = useRef<HTMLElement | null>(null)

  const requestClose = () => {
    if (busy || asking) return
    if (!unsaved) return close()
    before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setAsking(true)
  }

  return {
    requestClose,
    /** For Esc and the page behind, which would close the window by themselves. */
    hold: (event: Event) => {
      if (event.defaultPrevented || (!unsaved && !busy)) return
      event.preventDefault()
      requestClose()
    },
    question: {
      open: asking,
      onOpenChange: setAsking,
      texts: unsaved,
      onLeave: close,
      // The question has no trigger of its own: staying gives the focus back to where she was typing
      onCloseAutoFocus: (event: Event) => {
        event.preventDefault()
        before.current?.focus()
      },
    },
  }
}
