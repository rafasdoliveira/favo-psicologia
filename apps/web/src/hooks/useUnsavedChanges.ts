import { createContext, useContext, useEffect } from 'react'

interface UnsavedChanges {
  setUnsaved: (unsaved: boolean) => void
  /** Runs `go`, asking first when there is something to lose. */
  leave: (go: () => void) => void
}

/** Without the provider nothing is asked. */
export const UnsavedChangesContext = createContext<UnsavedChanges>({ setUnsaved: () => {}, leave: (go) => go() })

/** For what leaves the page without being a link, such as the menu. */
export function useLeave() {
  return useContext(UnsavedChangesContext).leave
}

/** While `unsaved`, leaving the page asks for confirmation. */
export function useUnsavedChanges(unsaved: boolean) {
  const { setUnsaved } = useContext(UnsavedChangesContext)
  useEffect(() => {
    setUnsaved(unsaved)
    return () => setUnsaved(false)
  }, [unsaved, setUnsaved])
}
