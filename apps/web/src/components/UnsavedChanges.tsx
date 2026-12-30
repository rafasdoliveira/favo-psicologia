import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LeaveQuestion } from '@/components/ui/leave-question'
import { KEEPS_THE_PAGE } from '@/hooks/useDrawerRoute'
import { UnsavedChangesContext, type LeaveTexts } from '@/hooks/useUnsavedChanges'

/** The link of the app this click would follow in this tab, if it is one. */
function linkOf(event: MouseEvent) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null
  const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href]')
  if (!link || link.hasAttribute(KEEPS_THE_PAGE) || (link.target && link.target !== '_self') || link.origin !== window.location.origin) return null
  return link
}

/** Asks before a link, the menu or closing the tab throws away what a page inside it has not saved (SPEC-009, AC-16). */
export function UnsavedChangesProvider({ children }: Readonly<{ children: ReactNode }>) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [owners, setOwners] = useState<Record<string, LeaveTexts | null>>({})
  const setUnsaved = useCallback(
    (owner: string, texts: LeaveTexts | null) => setOwners((current) => ((current[owner] ?? null) === texts ? current : { ...current, [owner]: texts })),
    [],
  )
  // The drawer, which comes last, speaks before the page behind it
  const unsaved = Object.values(owners).reverse().find((texts) => texts !== null) ?? null
  const [leaving, setLeaving] = useState<{ go: () => void; texts: LeaveTexts } | null>(null)

  const confirmed = useRef<HTMLAnchorElement | null>(null)
  const leave = useCallback((go: () => void) => (unsaved ? setLeaving({ go, texts: unsaved }) : go()), [unsaved])
  const value = useMemo(() => ({ setUnsaved, leave }), [setUnsaved, leave])

  useEffect(() => {
    if (!unsaved) return
    // In the capture phase, before the router sees the click
    const onClick = (event: MouseEvent) => {
      const link = linkOf(event)
      if (!link || link === confirmed.current) return
      const target = link.pathname + link.search + link.hash
      // The link of the page she is already on leaves nothing: the form stays as it is
      if (target === pathname + search) return
      event.preventDefault()
      event.stopPropagation()
      const follow = () => {
        if (!link.isConnected) return navigate(target)
        // Clicked again, and not only its address opened: a link may carry more, as the way back to a list
        confirmed.current = link
        link.click()
        confirmed.current = null
      }
      setLeaving({ go: follow, texts: unsaved })
    }
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    document.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [unsaved, navigate, pathname, search])

  return (
    <UnsavedChangesContext.Provider value={value}>
      {children}
      <LeaveQuestion
        open={leaving !== null}
        onOpenChange={(open) => !open && setLeaving(null)}
        texts={leaving?.texts}
        onLeave={() => leaving?.go()}
      />
    </UnsavedChangesContext.Provider>
  )
}
