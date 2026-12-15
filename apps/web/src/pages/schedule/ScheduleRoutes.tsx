import { Route, Routes } from 'react-router-dom'
import { AppointmentFormPage } from './AppointmentFormPage'
import { AppointmentPage } from './AppointmentPage'
import { SchedulePage } from './SchedulePage'

/** The screens of SPEC-005 and SPEC-006, inside the app's layout. */
export function ScheduleRoutes() {
  return (
    <Routes>
      <Route path="schedule" element={<SchedulePage />} />
      <Route path="schedule/new" element={<AppointmentFormPage />} />
      <Route path="schedule/:id" element={<AppointmentPage />} />
    </Routes>
  )
}
