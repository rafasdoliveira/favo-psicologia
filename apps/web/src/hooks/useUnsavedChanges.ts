import { createContext, useContext, useEffect } from 'react'

/** What the question says, in the words of the page that would lose something. */
export interface LeaveTexts {
  /** "Sair sem salvar" when left out. */
  action?: string
  description: string
  stay: string
}

interface UnsavedChanges {
  /** Null when there is nothing to lose. */
  setUnsaved: (texts: LeaveTexts | null) => void
  /** Runs `go`, asking first when there is something to lose. */
  leave: (go: () => void) => void
}

/** Without the provider nothing is asked. */
export const UnsavedChangesContext = createContext<UnsavedChanges>({ setUnsaved: () => {}, leave: (go) => go() })

/** For what leaves the page without being a link, such as the menu. */
export function useLeave() {
  return useContext(UnsavedChangesContext).leave
}

/** While `unsaved`, leaving the page asks for confirmation. `texts` is a constant of the page. */
export function useUnsavedChanges(unsaved: boolean, texts: LeaveTexts) {
  const { setUnsaved } = useContext(UnsavedChangesContext)
  useEffect(() => {
    setUnsaved(unsaved ? texts : null)
    return () => setUnsaved(null)
  }, [unsaved, texts, setUnsaved])
}
