import { createContext, useContext, useEffect, useState } from 'react'
import { useLocation, useNavigationType, type NavigationType } from 'react-router-dom'

/** What a list had in one entry of the browser's history: its address and the search that is not in it. */
interface SeenList {
  pathname: string
  address: string
  search: string
}

export interface ListMemory {
  remember: (entry: string, seen: SeenList) => void
  recall: (entry: string) => SeenList | undefined
  /** The entry of the last list seen. */
  last: () => string | undefined
  /** She went to another part of the app: the way back to a list is not the one she took before. */
  leaveTo: (pathname: string) => void
}

export function createListMemory(): ListMemory {
  const byEntry = new Map<string, SeenList>()
  let last: string | undefined
  return {
    remember: (entry, seen) => {
      byEntry.set(entry, seen)
      last = entry
    },
    recall: (entry) => byEntry.get(entry),
    last: () => last,
    leaveTo: (pathname) => {
      const list = last && byEntry.get(last)?.pathname
      if (list && pathname !== list && !pathname.startsWith(`${list}/`)) last = undefined
    },
  }
}

/** Only in memory: what she searched for is the name of a patient, which stays out of the address and of the browser's history. */
export const ListMemoryContext = createContext<ListMemory | null>(null)

/** How she came to the page: inside `Routes` with a location, the router always says "POP". */
export const CameByContext = createContext<NavigationType | null>(null)

/** Goes with the navigation of the menu, which opens a list from its start. */
export const FROM_START = { fromStart: true }

/**
 * The search of a list, applied and as typed. It comes back with the back button and with the link of `useWayBack`, stays
 * while she changes the page or a filter, and starts blank otherwise.
 */
export function useRememberedSearch() {
  const memory = useContext(ListMemoryContext)
  const { key, state } = useLocation()
  const routerCameBy = useNavigationType()
  const cameBy = useContext(CameByContext) ?? routerCameBy
  const { list, fromStart } = (state ?? {}) as { list?: string; fromStart?: boolean }
  const remembered = () => (memory?.recall(key) ?? (list ? memory?.recall(list) : undefined))?.search ?? ''
  const [search, setSearch] = useState(remembered)
  const [typed, setTyped] = useState(search)

  // The back button and the menu may go from one address of the list to another, with the page still open
  const [entry, setEntry] = useState(key)
  if (entry !== key) {
    setEntry(key)
    if (cameBy === 'POP' || fromStart) {
      const recalled = remembered()
      setSearch(recalled)
      setTyped(recalled)
    }
  }

  useRemember(search)

  return { search, setSearch, typed, setTyped }
}

function useRemember(search: string) {
  const memory = useContext(ListMemoryContext)
  const { key, pathname, search: query } = useLocation()
  useEffect(() => {
    memory?.remember(key, { pathname, address: pathname + query, search })
  }, [memory, key, pathname, query, search])
}

/** For a page whose address says all it shows, such as the schedule: what opens from it goes back to it as it was. */
export function useRememberedList() {
  useRemember('')
}

/** The props of the link to a list as she left it; to its start when she has been in another part of the app since. */
export function useWayBack(list: string) {
  const memory = useContext(ListMemoryContext)
  const last = memory?.last()
  const seen = last ? memory?.recall(last) : undefined
  // The memory forgets a list only after the page of another part is on the screen
  return seen?.pathname === list ? { to: seen.address, state: { list: last } } : { to: list }
}
