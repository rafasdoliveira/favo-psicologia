import { Route, Routes } from 'react-router-dom'
import { AccountsPage } from './AccountsPage'

/** The screens of the platform admin (US-008), inside the app's layout; none has patient data (ADR-023). */
export function AdminRoutes() {
  return (
    <Routes>
      <Route path="admin/accounts" element={<AccountsPage />} />
    </Routes>
  )
}
