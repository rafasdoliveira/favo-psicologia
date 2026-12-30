import { Route, Routes } from 'react-router-dom'
import { AppointmentFormPage } from './AppointmentFormPage'
import { AppointmentPage } from './AppointmentPage'
import { SchedulePage } from './SchedulePage'
import { ScheduleSettingsPage } from './ScheduleSettingsPage'

/** The screens of SPEC-005, SPEC-006, SPEC-030 and SPEC-031, inside the app's layout. */
export function ScheduleRoutes() {
  return (
    <Routes>
      <Route path="schedule" element={<SchedulePage />} />
      <Route path="schedule/new" element={<AppointmentFormPage />} />
      <Route path="schedule/settings" element={<ScheduleSettingsPage />} />
      <Route path="schedule/:id" element={<AppointmentPage />} />
    </Routes>
  )
}
