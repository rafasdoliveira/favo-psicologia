import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { DOCUMENT_MESSAGES, DOCUMENT_TYPES, startContent } from '@favo/shared'
import type { DocumentDefaults, DocumentType, MyAccount, Patient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { useDocumentDefaultsQuery } from '@/hooks/queries/useDocuments'
import { useMyAccountQuery } from '@/hooks/queries/useMyAccount'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { PatientPageLayout } from '@/pages/patients/PatientPageLayout'
import { RecordLoading } from '@/pages/records/RecordLoading'
import { newDocumentPath } from './document-paths'
import { DocumentEditor } from './DocumentEditor'
import { signerOf } from './signer'

/** `/patients/:id/documents/new/:type`: filled in with what the record and the schedule know (SPEC-026, AC-2, AC-6). */
export function NewDocumentPage() {
  const { id = '', type: asked } = useParams()
  const patient = usePatientQuery(id)
  const defaults = useDocumentDefaultsQuery(id)
  const account = useMyAccountQuery()
  if (!patient.data || !defaults.data || !account.data) return <RecordLoading patientId={id} queries={[patient, defaults, account]} />
  const type = DOCUMENT_TYPES.find((known) => known === asked)
  if (!type) {
    return (
      <PatientPageLayout patient={patient.data} title="Novo documento" back={{ to: newDocumentPath(id), label: 'Ver os tipos de documento' }}>
        <FormAlert>{DOCUMENT_MESSAGES.type}</FormAlert>
      </PatientPageLayout>
    )
  }
  return <NewDocument patient={patient.data} type={type} defaults={defaults.data} account={account.data} />
}

interface NewDocumentProps {
  patient: Patient
  type: DocumentType
  defaults: DocumentDefaults
  account: MyAccount
}

function NewDocument({ patient, type, defaults, account }: Readonly<NewDocumentProps>) {
  // The id is the same in every try, so a save whose answer was lost is not stored twice
  const [draft] = useState(() => ({ id: crypto.randomUUID() as string, type, content: startContent(type, defaults), revision: 0, savedAt: null }))
  return <DocumentEditor patient={patient} draft={draft} signer={signerOf(account)} demand={defaults.demand} />
}
