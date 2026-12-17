import { Route, Routes } from 'react-router-dom'
import { AccountsPage } from './AccountsPage'
import { PlatformTicketPage } from './PlatformTicketPage'
import { PlatformTicketsPage } from './PlatformTicketsPage'
import { UsagePage } from './UsagePage'

/** The screens of the platform admin (US-008), inside the app's layout; none has patient data (ADR-023). */
export function AdminRoutes() {
  return (
    <Routes>
      <Route path="admin/accounts" element={<AccountsPage />} />
      <Route path="admin/tickets" element={<PlatformTicketsPage />} />
      <Route path="admin/tickets/:id" element={<PlatformTicketPage />} />
      <Route path="admin/usage" element={<UsagePage />} />
    </Routes>
  )
}
