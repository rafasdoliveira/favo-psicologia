import type { ReactElement } from 'react'
import { matchPath, Route, Routes } from 'react-router-dom'
import { CareDrawer } from '@/pages/care/CareDrawer'
import { carePath } from '@/pages/care/care-status'
import { AcceptRequestDrawer } from '@/pages/clinic/AcceptRequestDrawer'
import { NewRentalDrawer } from '@/pages/clinic/NewRentalDrawer'
import { RentalDrawer } from '@/pages/clinic/RentalDrawer'
import { RenterDrawer } from '@/pages/clinic/RenterDrawer'
import { RoomDrawer } from '@/pages/clinic/RoomDrawer'
import { DeliveryDrawer } from '@/pages/documents/DeliveryDrawer'
import { documentPath, documentsPath } from '@/pages/documents/document-paths'
import { RecordCopyDrawer } from '@/pages/documents/RecordCopyDrawer'
import { PatientDrawer } from '@/pages/patients/PatientDrawer'
import { RequestDrawer } from '@/pages/rooms/RequestDrawer'
import { roomPath } from '@/pages/rooms/search'
import { BlockDrawer } from '@/pages/schedule/BlockDrawer'
import { NewAppointmentDrawer } from '@/pages/schedule/NewAppointmentDrawer'
import { NewTicketDrawer } from '@/pages/support/NewTicketDrawer'

interface DrawerRoute {
  path: string
  /** The page behind when the address is opened directly. */
  behind: (params: Record<string, string | undefined>) => string
  element: ReactElement
}

/** The addresses that open over another page instead of taking its place (SPEC-022). */
const DRAWERS: DrawerRoute[] = [
  { path: '/patients/new', behind: () => '/patients', element: <PatientDrawer /> },
  { path: '/patients/:id/edit', behind: ({ id }) => `/patients/${id}/registration`, element: <PatientDrawer /> },
  { path: '/schedule/new', behind: () => '/schedule', element: <NewAppointmentDrawer /> },
  { path: '/schedule/block', behind: () => '/schedule', element: <BlockDrawer /> },
  ...(['contract', 'goals', 'referral', 'closing'] as const).map((form) => ({
    path: `/patients/:id/care/${form}`,
    behind: ({ id = '' }) => carePath(id),
    element: <CareDrawer key={form} form={form} />,
  })),
  { path: '/patients/:id/documents/record', behind: ({ id = '' }) => documentsPath(id), element: <RecordCopyDrawer /> },
  {
    path: '/patients/:id/documents/:documentId/delivery',
    behind: ({ id = '', documentId = '' }) => documentPath(id, documentId),
    element: <DeliveryDrawer />,
  },
  { path: '/clinic/rooms/new', behind: () => '/clinic/rooms', element: <RoomDrawer /> },
  { path: '/clinic/rooms/:id/edit', behind: () => '/clinic/rooms', element: <RoomDrawer /> },
  { path: '/clinic/renters/new', behind: () => '/clinic/renters', element: <RenterDrawer /> },
  { path: '/clinic/renters/:id/edit', behind: () => '/clinic/renters', element: <RenterDrawer /> },
  { path: '/clinic/rentals/new', behind: () => '/clinic', element: <NewRentalDrawer /> },
  { path: '/clinic/rentals/:id', behind: () => '/clinic', element: <RentalDrawer /> },
  { path: '/clinic/requests/:id', behind: () => '/clinic/requests', element: <AcceptRequestDrawer /> },
  { path: '/rooms/:id/request', behind: ({ id = '' }) => roomPath(id), element: <RequestDrawer /> },
  { path: '/support/new', behind: () => '/support', element: <NewTicketDrawer /> },
]

/** The page behind the drawer of this address when it is opened directly; null for an address without a drawer. */
export function behindDrawerAt(pathname: string) {
  for (const { path, behind } of DRAWERS) {
    const match = matchPath(path, pathname)
    if (match) return behind(match.params)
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
