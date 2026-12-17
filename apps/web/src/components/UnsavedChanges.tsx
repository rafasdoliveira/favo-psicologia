import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/index'
import { UnsavedChangesContext, type LeaveTexts } from '@/hooks/useUnsavedChanges'

/** The link of the app this click would follow in this tab, if it is one. */
function linkOf(event: MouseEvent) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null
  const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href]')
  if (!link || (link.target && link.target !== '_self') || link.origin !== window.location.origin) return null
  return link.pathname + link.search + link.hash
}

/** Asks before a link, the menu or closing the tab throws away what a page inside it has not saved (SPEC-009, AC-16). */
export function UnsavedChangesProvider({ children }: Readonly<{ children: ReactNode }>) {
  const navigate = useNavigate()
  const [unsaved, setUnsaved] = useState<LeaveTexts | null>(null)
  const [leaving, setLeaving] = useState<{ go: () => void; texts: LeaveTexts } | null>(null)

  const action = leaving?.texts.action ?? 'Sair sem salvar'

  const leave = useCallback((go: () => void) => (unsaved ? setLeaving({ go, texts: unsaved }) : go()), [unsaved])
  const value = useMemo(() => ({ setUnsaved, leave }), [leave])

  useEffect(() => {
    if (!unsaved) return
    // In the capture phase, before the router sees the click
    const onClick = (event: MouseEvent) => {
      const target = linkOf(event)
      if (!target) return
      event.preventDefault()
      event.stopPropagation()
      setLeaving({ go: () => navigate(target), texts: unsaved })
    }
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    document.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [unsaved, navigate])

  return (
    <UnsavedChangesContext.Provider value={value}>
      {children}
      <AlertDialog open={leaving !== null} onOpenChange={(open) => !open && setLeaving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{action}?</AlertDialogTitle>
            <AlertDialogDescription>{leaving?.texts.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              {leaving?.texts.stay}
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              onClick={() => leaving?.go()}
            >
              {action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </UnsavedChangesContext.Provider>
  )
}
