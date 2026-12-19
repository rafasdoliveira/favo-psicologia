import { useRef, type MouseEvent } from 'react'

/**
 * For a confirmation after which the page moves the focus itself (to the title): confirming keeps the dialog from
 * taking the focus back to the button that opened it, while cancelling still gives it back.
 */
export function useConfirmFocus() {
  const confirmed = useRef(false)
  return {
    onOpen: () => {
      confirmed.current = false
    },
    onCloseAutoFocus: (event: Event) => {
      if (confirmed.current) event.preventDefault()
    },
    confirm: (action: () => void) => (_event: MouseEvent) => {
      confirmed.current = true
      action()
    },
  }
}
