import type { ReactElement } from 'react'
import { matchPath, Route, Routes } from 'react-router-dom'
import { PatientDrawer } from '@/pages/patients/PatientDrawer'
import { BlockDrawer } from '@/pages/schedule/BlockDrawer'

interface DrawerRoute {
  path: string
  /** The page behind when the address is opened directly. */
  behind: (id: string) => string
  element: ReactElement
}

/** The addresses that open over another page instead of taking its place (SPEC-022). */
const DRAWERS: DrawerRoute[] = [
  { path: '/patients/new', behind: () => '/patients', element: <PatientDrawer /> },
  { path: '/patients/:id/edit', behind: (id) => `/patients/${id}/registration`, element: <PatientDrawer /> },
  { path: '/schedule/block', behind: () => '/schedule', element: <BlockDrawer /> },
]

/** The page behind the drawer of this address when it is opened directly; null for an address without a drawer. */
export function behindDrawerAt(pathname: string) {
  for (const { path, behind } of DRAWERS) {
    const match = matchPath(path, pathname)
    if (match) return behind(match.params.id ?? '')
  }
  return null
}

export function DrawerRoutes() {
  return (
    <Routes>
      {DRAWERS.map(({ path, element }) => (
        <Route key={path} path={path} element={element} />
      ))}
      <Route path="*" element={null} />
    </Routes>
  )
}
