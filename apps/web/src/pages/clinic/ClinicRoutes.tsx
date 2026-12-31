import { Navigate, Route, Routes } from 'react-router-dom'
import { ClinicLayout } from './ClinicLayout'
import { PlacePage } from './PlacePage'
import { RentersPage } from './RentersPage'
import { RoomsPage } from './RoomsPage'

/** The screens of who sublets rooms (SPEC-033), inside the app's layout. */
export function ClinicRoutes() {
  return (
    <Routes>
      <Route path="clinic" element={<Navigate to="/clinic/rooms" replace />} />
      <Route path="clinic/place" element={<PlacePage />} />
      <Route element={<ClinicLayout />}>
        <Route path="clinic/rooms" element={<RoomsPage />} />
        <Route path="clinic/renters" element={<RentersPage />} />
      </Route>
    </Routes>
  )
}
