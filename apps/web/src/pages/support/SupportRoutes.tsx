import { Route, Routes } from 'react-router-dom'
import { NewTicketPage } from './NewTicketPage'
import { TicketPage } from './TicketPage'
import { TicketsPage } from './TicketsPage'

/** The screens of SPEC-013, inside the app's layout. */
export function SupportRoutes() {
  return (
    <Routes>
      <Route path="support" element={<TicketsPage />} />
      <Route path="support/new" element={<NewTicketPage />} />
      <Route path="support/:id" element={<TicketPage />} />
    </Routes>
  )
}
