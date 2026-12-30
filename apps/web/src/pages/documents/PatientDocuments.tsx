import { Link } from 'react-router-dom'
import { DOCUMENT_MESSAGES } from '@favo/shared'
import { useDocumentsQuery } from '@/hooks/queries/useDocuments'
import { SectionFailure } from '@/pages/records/SectionFailure'
import { documentsPath, newDocumentPath } from './document-paths'
import { DocumentList } from './DocumentList'

const LINK = 'font-medium text-link hover:underline'
/** The others are in the page of the documents. */
const LATEST = 3

/** "Documentos" in the page of the patient: the latest ones and the way to them (SPEC-026, AC-18). */
export function PatientDocuments({ patientId }: Readonly<{ patientId: string }>) {
  const query = useDocumentsQuery(patientId)
  return (
    <section aria-labelledby="record-documents" className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <h2 id="record-documents" className="text-sm font-semibold text-ink">
        Documentos
      </h2>
      {query.isPending && <p className="text-sm text-muted">Carregando...</p>}
      <SectionFailure query={query} />
      {query.data && (
        <>
          {query.data.documents.length > 0 ? (
            <DocumentList patientId={patientId} documents={query.data.documents.slice(0, LATEST)} />
          ) : (
            <p className="text-sm text-body">{DOCUMENT_MESSAGES.none}</p>
          )}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link to={documentsPath(patientId)} className={LINK}>
              Ver documentos
            </Link>
            <Link to={newDocumentPath(patientId)} className={LINK}>
              Novo documento
            </Link>
          </div>
        </>
      )}
    </section>
  )
}
