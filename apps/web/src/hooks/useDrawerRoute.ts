import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, type Location } from 'react-router-dom'
import { UnsavedChangesContext } from './useUnsavedChanges'

/** Goes with the navigation that opens a drawer: the page that stays behind it. */
interface DrawerEntry {
  behind?: Location
}

/** On a link that opens over the page: nothing typed in it is lost, so `UnsavedChanges` does not ask. */
export const KEEPS_THE_PAGE = 'data-keeps-the-page'

/** The page behind the drawer of this address: the one it was opened from or, opened directly, `fallback`. */
export function pageBehind(location: Location, fallback: string): Location {
  return (location.state as DrawerEntry | null)?.behind ?? { pathname: fallback, search: '', hash: '', state: null, key: 'default' }
}

/** The props of a link to a drawer, which opens over the page the link is in. */
export function useDrawerLink(to: string) {
  const behind = useLocation()
  return { to, state: { behind } satisfies DrawerEntry, [KEEPS_THE_PAGE]: '' }
}

/**
 * The ways out of the drawer of this address, whose page behind is `fallback` when it was opened directly. Once it was left, as
 * by the back button while it saved, they do nothing: they would take her away from where she went.
 */
export function useDrawerExit(fallback: string) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const behind = (state as DrawerEntry | null)?.behind
  // Asked as it opens, before the drawer has something of its own to lose
  const [behindUnsaved] = useState(useContext(UnsavedChangesContext).unsaved)
  const isOpen = useRef(false)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])
  /** To the page behind, as it was. */
  const close = useCallback(() => {
    if (!isOpen.current) return
    if (behind) navigate(-1)
    else navigate(fallback, { replace: true })
  }, [behind, fallback, navigate])
  /** After saving, to `to`, unless the page behind would lose what was typed in it; the back button does not return to the drawer. */
  const leaveTo = useCallback(
    (to: string) => {
      if (!isOpen.current) return
      if (behind && (behindUnsaved || behind.pathname === to)) navigate(-1)
      else navigate(to, { replace: true })
    },
    [behind, behindUnsaved, navigate],
  )
  return { close, leaveTo }
}
