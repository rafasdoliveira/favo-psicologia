import { Route, Routes } from 'react-router-dom'
import { FinancesPage } from './FinancesPage'
import { ReceiptFilePage } from './ReceiptFilePage'

/** The finances (SPEC-008) and the files of the receipts (SPEC-029), inside the app's layout. */
export function FinancesRoutes() {
  return (
    <Routes>
      <Route path="finances" element={<FinancesPage />} />
      <Route path="finances/receipts/:id" element={<ReceiptFilePage />} />
    </Routes>
  )
}
