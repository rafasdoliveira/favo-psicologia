import { Route, Routes } from 'react-router-dom'
import { AnamnesisPage } from '@/pages/records/AnamnesisPage'
import { AnamnesisVersionPage } from '@/pages/records/AnamnesisVersionPage'
import { PatientFormPage } from './PatientFormPage'
import { PatientRecordPage } from './PatientRecordPage'
import { PatientsPage } from './PatientsPage'

/** The screens of SPEC-004 and the anamnesis of SPEC-009 and SPEC-010, inside the app's layout. */
export function PatientRoutes() {
  return (
    <Routes>
      <Route path="patients" element={<PatientsPage />} />
      <Route path="patients/new" element={<PatientFormPage />} />
      <Route path="patients/:id" element={<PatientRecordPage />} />
      <Route path="patients/:id/anamnesis" element={<AnamnesisPage />} />
      <Route path="patients/:id/anamnesis/versions/:number" element={<AnamnesisVersionPage />} />
      <Route path="patients/:id/edit" element={<PatientFormPage />} />
    </Routes>
  )
}
