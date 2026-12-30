import { useCallback } from 'react'
import { useLocation, useNavigate, type Location } from 'react-router-dom'

/** Goes with the navigation that opens a drawer: the page that stays behind it. */
interface DrawerEntry {
  behind?: Location
}

/** The page behind the drawer of this address: the one it was opened from or, opened directly, `fallback`. */
export function pageBehind(location: Location, fallback: string): Location {
  return (location.state as DrawerEntry | null)?.behind ?? { pathname: fallback, search: '', hash: '', state: null, key: 'default' }
}

/** The props of a link to a drawer, which opens over the page the link is in. */
export function useDrawerLink(to: string) {
  const behind = useLocation()
  return { to, state: { behind } satisfies DrawerEntry }
}

/** The ways out of the drawer of this address, whose page behind is `fallback` when it was opened directly. */
export function useDrawerExit(fallback: string) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const behind = (state as DrawerEntry | null)?.behind
  /** To the page behind, as it was. */
  const close = useCallback(() => {
    if (behind) navigate(-1)
    else navigate(fallback, { replace: true })
  }, [behind, fallback, navigate])
  /** After saving, to `to`; the back button does not return to the drawer. */
  const leaveTo = useCallback(
    (to: string) => {
      if (behind?.pathname === to) navigate(-1)
      else navigate(to, { replace: true })
    },
    [behind, navigate],
  )
  return { close, leaveTo }
}
