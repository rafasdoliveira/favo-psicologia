import { Route, Routes } from 'react-router-dom'
import { CareFormPage } from '@/pages/care/CareFormPage'
import { CarePage } from '@/pages/care/CarePage'
import { DeliveryPage } from '@/pages/documents/DeliveryPage'
import { DocumentPage } from '@/pages/documents/DocumentPage'
import { DocumentsPage } from '@/pages/documents/DocumentsPage'
import { DocumentTypesPage } from '@/pages/documents/DocumentTypesPage'
import { NewDocumentPage } from '@/pages/documents/NewDocumentPage'
import { RecordCopyPage } from '@/pages/documents/RecordCopyPage'
import { AnamnesisPage } from '@/pages/records/AnamnesisPage'
import { AnamnesisVersionPage } from '@/pages/records/AnamnesisVersionPage'
import { ProgressNoteEditPage } from '@/pages/records/ProgressNoteEditPage'
import { ProgressNoteFormPage } from '@/pages/records/ProgressNoteFormPage'
import { ProgressNoteHistoryPage } from '@/pages/records/ProgressNoteHistoryPage'
import { ProgressNotesPage } from '@/pages/records/ProgressNotesPage'
import { PatientFormPage } from './PatientFormPage'
import { PatientRecordPage } from './PatientRecordPage'
import { PatientsPage } from './PatientsPage'

/** The screens of SPEC-004, the clinical record (SPEC-009 to SPEC-012), the care (SPEC-025) and the documents (SPEC-026, SPEC-027), inside the app's layout. */
export function PatientRoutes() {
  return (
    <Routes>
      <Route path="patients" element={<PatientsPage />} />
      <Route path="patients/new" element={<PatientFormPage />} />
      <Route path="patients/:id" element={<PatientRecordPage />} />
      <Route path="patients/:id/care" element={<CarePage />} />
      {(['contract', 'goals', 'referral', 'closing'] as const).map((form) => (
        <Route key={form} path={`patients/:id/care/${form}`} element={<CareFormPage key={form} form={form} />} />
      ))}
      <Route path="patients/:id/documents" element={<DocumentsPage />} />
      <Route path="patients/:id/documents/new" element={<DocumentTypesPage />} />
      <Route path="patients/:id/documents/new/:type" element={<NewDocumentPage />} />
      <Route path="patients/:id/documents/record" element={<RecordCopyPage />} />
      <Route path="patients/:id/documents/:documentId" element={<DocumentPage />} />
      <Route path="patients/:id/documents/:documentId/delivery" element={<DeliveryPage />} />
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
