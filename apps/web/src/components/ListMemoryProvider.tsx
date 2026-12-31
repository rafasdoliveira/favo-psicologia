import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { createListMemory, ListMemoryContext } from '@/hooks/useListMemory'
import { behindDrawerAt } from '@/pages/drawers'

/** Keeps how the list of patients was left while she is signed in; it goes away with the sign-out and with a reload. */
export function ListMemoryProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [memory] = useState(createListMemory)
  const { pathname } = useLocation()
  useEffect(() => {
    // A drawer opens over the page she is on, even with an address of another part (SPEC-023, AC-12)
    if (behindDrawerAt(pathname) === null) memory.leaveTo(pathname)
  }, [memory, pathname])
  return <ListMemoryContext.Provider value={memory}>{children}</ListMemoryContext.Provider>
}
