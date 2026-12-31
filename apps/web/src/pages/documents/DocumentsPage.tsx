import { Link, useParams } from 'react-router-dom'
import { DOCUMENT_MESSAGES } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { useDocumentsQuery } from '@/hooks/queries/useDocuments'
import { RecordLoading } from '@/pages/records/RecordLoading'
import { newDocumentPath } from './document-paths'
import { DocumentList } from './DocumentList'
import { RecordCopyBox } from './RecordCopyBox'

/** `/patients/:id/documents`: the tab with the drafts and what was issued (SPEC-026, AC-18). */
export function DocumentsPage() {
  const { id = '' } = useParams()
  const documents = useDocumentsQuery(id)
  if (!documents.data) return <RecordLoading patientId={id} queries={[documents]} />
  const { documents: list, recordCopy } = documents.data
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,23.75rem)] lg:gap-12">
      <section aria-labelledby="documents" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="documents" className="text-lg font-bold text-ink">
            Documentos
          </h2>
          <Link to={newDocumentPath(id)} className={buttonStyles()}>
            Novo documento
          </Link>
        </div>
        {list.length > 0 ? <DocumentList patientId={id} documents={list} /> : <p className="text-base text-muted">{DOCUMENT_MESSAGES.none}</p>}
      </section>
      <div className="min-w-0 space-y-4">
        <RecordCopyBox patientId={id} recordCopy={recordCopy} />
        <section aria-labelledby="documents-keeping" className="space-y-2 rounded-xl bg-canvas p-5 text-base text-body">
          <h2 id="documents-keeping" className="text-lg font-bold text-ink">
            Guarda dos documentos
          </h2>
          <p>Cada documento emitido fica guardado por no mínimo 5 anos, com o protocolo de entrega.</p>
        </section>
      </div>
    </div>
  )
}
