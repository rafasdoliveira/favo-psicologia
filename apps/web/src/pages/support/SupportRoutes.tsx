import { Route, Routes } from 'react-router-dom'
import { SupportPage } from './SupportPage'

/** The screens of SPEC-013 and SPEC-024, inside the app's layout; `/support/new` is a drawer over them. */
export function SupportRoutes() {
  return (
    <Routes>
      <Route path="support/:id?" element={<SupportPage />} />
    </Routes>
  )
}
