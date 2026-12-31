import { createContext, useContext, useEffect, useId } from 'react'

/** What the question says, in the words of the page that would lose something. */
export interface LeaveTexts {
  /** "Sair sem salvar" when left out. */
  action?: string
  description: string
  stay: string
}

interface UnsavedChanges {
  /** By who would lose it, since a drawer opens over a page with its own; null when there is nothing to lose. */
  setUnsaved: (owner: string, texts: LeaveTexts | null) => void
  /**
   * Runs `go`, asking first when there is something to lose. `after` moves the focus, which it cannot while the question is on
   * the screen.
   */
  leave: (go: () => void, after?: () => void) => void
  /** Whether there is something to lose now. */
  unsaved: boolean
}

export function runAll(go: () => void, after?: () => void) {
  go()
  after?.()
}

/** Without the provider nothing is asked. */
export const UnsavedChangesContext = createContext<UnsavedChanges>({ setUnsaved: () => {}, leave: runAll, unsaved: false })

/** For what leaves the page without being a link, such as the menu. */
export function useLeave() {
  return useContext(UnsavedChangesContext).leave
}

/** While `unsaved`, leaving the page asks for confirmation. `texts` is a constant of the page. */
export function useUnsavedChanges(unsaved: boolean, texts: LeaveTexts) {
  const { setUnsaved } = useContext(UnsavedChangesContext)
  const owner = useId()
  useEffect(() => {
    setUnsaved(owner, unsaved ? texts : null)
    return () => setUnsaved(owner, null)
  }, [owner, unsaved, texts, setUnsaved])
}
