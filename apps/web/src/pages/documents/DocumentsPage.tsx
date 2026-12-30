import { Link, useParams } from 'react-router-dom'
import { DOCUMENT_MESSAGES } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { useDocumentsQuery } from '@/hooks/queries/useDocuments'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { PatientPageLayout } from '@/pages/patients/PatientPageLayout'
import { RecordLoading } from '@/pages/records/RecordLoading'
import { newDocumentPath } from './document-paths'
import { DocumentList } from './DocumentList'
import { RecordCopyBox } from './RecordCopyBox'

const BOX = 'space-y-2 rounded-xl border border-line bg-surface p-4 text-sm text-body'

/** `/patients/:id/documents`: the drafts and what was issued (SPEC-026, AC-18). */
export function DocumentsPage() {
  const { id = '' } = useParams()
  const patient = usePatientQuery(id)
  const documents = useDocumentsQuery(id)
  if (!patient.data || !documents.data) return <RecordLoading patientId={id} queries={[patient, documents]} />
  const { documents: list, recordCopy } = documents.data
  return (
    <PatientPageLayout patient={patient.data} title="Documentos">
      <Link to={newDocumentPath(id)} className={buttonStyles()}>
        Novo documento
      </Link>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Documentos do paciente" className="rounded-xl border border-line bg-surface p-4">
          {list.length > 0 ? <DocumentList patientId={id} documents={list} /> : <p className="text-sm text-body">{DOCUMENT_MESSAGES.none}</p>}
        </section>
        <div className="space-y-4">
          <RecordCopyBox patientId={id} recordCopy={recordCopy} />
          <section aria-labelledby="documents-keeping" className={BOX}>
            <h2 id="documents-keeping" className="text-sm font-semibold text-ink">
              Guarda dos documentos
            </h2>
            <p>Cada documento emitido fica guardado por no mínimo 5 anos, com o protocolo de entrega.</p>
          </section>
        </div>
      </div>
    </PatientPageLayout>
  )
}
