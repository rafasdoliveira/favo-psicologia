import { Route, Routes } from 'react-router-dom'
import { ClinicLayout } from './ClinicLayout'
import { OccupationPage } from './OccupationPage'
import { PaymentsPage } from './PaymentsPage'
import { PlacePage } from './PlacePage'
import { RentersPage } from './RentersPage'
import { RequestsPage } from './RequestsPage'
import { RoomsPage } from './RoomsPage'

/** The screens of who sublets rooms (SPEC-033, SPEC-034), inside the app's layout. */
export function ClinicRoutes() {
  return (
    <Routes>
      <Route path="clinic/place" element={<PlacePage />} />
      <Route element={<ClinicLayout />}>
        <Route path="clinic" element={<OccupationPage />} />
        <Route path="clinic/rooms" element={<RoomsPage />} />
        <Route path="clinic/renters" element={<RentersPage />} />
        <Route path="clinic/requests" element={<RequestsPage />} />
        <Route path="clinic/payments" element={<PaymentsPage />} />
      </Route>
    </Routes>
  )
}
