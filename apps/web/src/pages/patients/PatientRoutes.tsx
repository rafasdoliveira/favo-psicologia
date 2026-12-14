import { Route, Routes } from 'react-router-dom'
import { PatientFormPage } from './PatientFormPage'
import { PatientRecordPage } from './PatientRecordPage'
import { PatientsPage } from './PatientsPage'

/** The screens of SPEC-004, inside the app's layout. */
export function PatientRoutes() {
  return (
    <Routes>
      <Route path="patients" element={<PatientsPage />} />
      <Route path="patients/new" element={<PatientFormPage />} />
      <Route path="patients/:id" element={<PatientRecordPage />} />
      <Route path="patients/:id/edit" element={<PatientFormPage />} />
    </Routes>
  )
}
