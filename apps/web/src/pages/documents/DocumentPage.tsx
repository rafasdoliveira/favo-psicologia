import { useParams } from 'react-router-dom'
import type { DocumentType, Patient, PsychologicalDocument } from '@favo/shared'
import { useDocumentDefaultsQuery, useDocumentQuery } from '@/hooks/queries/useDocuments'
import { useMyAccountQuery } from '@/hooks/queries/useMyAccount'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { RecordLoading } from '@/pages/records/RecordLoading'
import { DocumentEditor } from './DocumentEditor'
import { IssuedDocument } from './IssuedDocument'
import { signerOf } from './signer'

/** `/patients/:id/documents/:documentId`: written while a draft, only read once issued (SPEC-026). */
export function DocumentPage() {
  const { id = '', documentId = '' } = useParams()
  const patient = usePatientQuery(id)
  const document = useDocumentQuery(id, documentId)
  if (!patient.data || !document.data) return <RecordLoading patientId={id} queries={[patient, document]} />
  const { page, issuedOn } = document.data
  if (page && issuedOn) return <IssuedDocument patient={patient.data} document={document.data} page={page} issuedOn={issuedOn} />
  return <DraftDocument key={documentId} patient={patient.data} document={document.data} />
}

function DraftDocument({ patient, document }: Readonly<{ patient: Patient; document: PsychologicalDocument }>) {
  const account = useMyAccountQuery()
  // Only offers the demand: without it the draft is written all the same
  const defaults = useDocumentDefaultsQuery(patient.id)
  if (!account.data) return <RecordLoading patientId={patient.id} queries={[account]} />
  // A copy of the record is born issued, so a draft is always of one of the kinds
  const draft = { ...document, type: document.type as DocumentType }
  return <DocumentEditor patient={patient} draft={draft} signer={signerOf(account.data)} demand={defaults.data?.demand ?? ''} />
}
