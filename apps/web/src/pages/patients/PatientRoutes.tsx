import { Route, Routes } from 'react-router-dom'
import { CarePage } from '@/pages/care/CarePage'
import { DocumentPage } from '@/pages/documents/DocumentPage'
import { DocumentsPage } from '@/pages/documents/DocumentsPage'
import { DocumentTypesPage } from '@/pages/documents/DocumentTypesPage'
import { NewDocumentPage } from '@/pages/documents/NewDocumentPage'
import { PatientFinances } from '@/pages/finances/PatientFinances'
import { AnamnesisPage } from '@/pages/records/AnamnesisPage'
import { AnamnesisVersionPage } from '@/pages/records/AnamnesisVersionPage'
import { ProgressNoteEditPage } from '@/pages/records/ProgressNoteEditPage'
import { ProgressNoteFormPage } from '@/pages/records/ProgressNoteFormPage'
import { ProgressNoteHistoryPage } from '@/pages/records/ProgressNoteHistoryPage'
import { ProgressNotesPage } from '@/pages/records/ProgressNotesPage'
import { PatientLayout } from './PatientLayout'
import { PatientOverview } from './PatientOverview'
import { PatientRegistration } from './PatientRegistration'
import { PatientsPage } from './PatientsPage'

/** The list, the page of the patient with its tabs and the pages of clinical text; the form is a drawer (`pages/drawers.tsx`). */
export function PatientRoutes() {
  return (
    <Routes>
      <Route path="patients" element={<PatientsPage />} />
      <Route path="patients/:id" element={<PatientLayout />}>
        <Route index element={<PatientOverview />} />
        <Route path="care" element={<CarePage />} />
        <Route path="anamnesis" element={<AnamnesisPage />} />
        <Route path="notes" element={<ProgressNotesPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="finances" element={<PatientFinances />} />
        <Route path="registration" element={<PatientRegistration />} />
      </Route>
      <Route path="patients/:id/documents/new" element={<DocumentTypesPage />} />
      <Route path="patients/:id/documents/new/:type" element={<NewDocumentPage />} />
      <Route path="patients/:id/documents/:documentId" element={<DocumentPage />} />
      <Route path="patients/:id/anamnesis/versions/:number" element={<AnamnesisVersionPage />} />
      <Route path="patients/:id/notes/new" element={<ProgressNoteFormPage />} />
      <Route path="patients/:id/notes/:noteId/edit" element={<ProgressNoteEditPage />} />
      <Route path="patients/:id/notes/:noteId/history" element={<ProgressNoteHistoryPage />} />
    </Routes>
  )
}
