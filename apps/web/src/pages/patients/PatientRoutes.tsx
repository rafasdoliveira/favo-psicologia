import { Route, Routes } from 'react-router-dom'
import { AnamnesisPage } from '@/pages/records/AnamnesisPage'
import { AnamnesisVersionPage } from '@/pages/records/AnamnesisVersionPage'
import { ProgressNoteEditPage } from '@/pages/records/ProgressNoteEditPage'
import { ProgressNoteFormPage } from '@/pages/records/ProgressNoteFormPage'
import { ProgressNoteHistoryPage } from '@/pages/records/ProgressNoteHistoryPage'
import { ProgressNotesPage } from '@/pages/records/ProgressNotesPage'
import { PatientFormPage } from './PatientFormPage'
import { PatientRecordPage } from './PatientRecordPage'
import { PatientsPage } from './PatientsPage'

/** The screens of SPEC-004 and the clinical record (SPEC-009 to SPEC-012), inside the app's layout. */
export function PatientRoutes() {
  return (
    <Routes>
      <Route path="patients" element={<PatientsPage />} />
      <Route path="patients/new" element={<PatientFormPage />} />
      <Route path="patients/:id" element={<PatientRecordPage />} />
      <Route path="patients/:id/anamnesis" element={<AnamnesisPage />} />
      <Route path="patients/:id/anamnesis/versions/:number" element={<AnamnesisVersionPage />} />
      <Route path="patients/:id/notes" element={<ProgressNotesPage />} />
      <Route path="patients/:id/notes/new" element={<ProgressNoteFormPage />} />
      <Route path="patients/:id/notes/:noteId/edit" element={<ProgressNoteEditPage />} />
      <Route path="patients/:id/notes/:noteId/history" element={<ProgressNoteHistoryPage />} />
      <Route path="patients/:id/edit" element={<PatientFormPage />} />
    </Routes>
  )
}
