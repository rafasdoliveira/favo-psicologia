import { Link } from 'react-router-dom'
import { DOCUMENT_MODELS, DOCUMENT_STATUS_LABELS, documentSubtitle } from '@favo/shared'
import type { DocumentStatus, DocumentSummary } from '@favo/shared'
import { cn } from '@/lib/utils'
import { documentPath } from './document-paths'

/** Each one with how it stands; the link opens it (SPEC-026, AC-18). */
export function DocumentList({ patientId, documents }: Readonly<{ patientId: string; documents: DocumentSummary[] }>) {
  return (
    <ul className="divide-y divide-line border-b border-line">
      {documents.map((document) => (
        <li key={document.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4 first:pt-1">
          <div className="min-w-0">
            <Link to={documentPath(patientId, document.id)} className="text-base font-semibold text-link hover:underline">
              {DOCUMENT_MODELS[document.type].name}
            </Link>
            <p className="break-words text-base text-muted">{documentSubtitle(document)}</p>
          </div>
          <StatusBadge status={document.status} />
        </li>
      ))}
    </ul>
  )
}

function StatusBadge({ status }: Readonly<{ status: DocumentStatus }>) {
  const toDeliver = status === 'issued'
  return (
    <span className={cn('whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium', toDeliver ? 'bg-warning-soft text-warning' : 'bg-subtle text-muted')}>
      {DOCUMENT_STATUS_LABELS[status]}
    </span>
  )
}
