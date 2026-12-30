import { Link } from 'react-router-dom'
import { formatDateBr, RECORD_COPY_MESSAGES } from '@favo/shared'
import type { RecordCopySummary } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { documentPath, documentsPath } from './document-paths'

/** "Prontuário completo", beside the documents: the last copy and the way to a new one (SPEC-027, AC-8). */
export function RecordCopyBox({ patientId, recordCopy: { latest, deliveredOn } }: Readonly<{ patientId: string; recordCopy: RecordCopySummary }>) {
  return (
    <section aria-labelledby="record-copy" className="space-y-2 rounded-xl border border-line bg-surface p-4 text-sm text-body">
      <h2 id="record-copy" className="text-sm font-semibold text-ink">
        Prontuário completo
      </h2>
      {latest && !latest.deliveredOn && <p>Cópia gerada em {formatDateBr(latest.issuedOn)}, falta entregar.</p>}
      {deliveredOn && <p>Última cópia entregue em {formatDateBr(deliveredOn)}.</p>}
      {!latest && <p>{RECORD_COPY_MESSAGES.right}</p>}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Link to={`${documentsPath(patientId)}/record`} className={buttonStyles({ variant: 'outline' })}>
          Preparar prontuário
        </Link>
        {latest && (
          <Link to={documentPath(patientId, latest.id)} className="font-medium text-link hover:underline">
            Ver cópia
          </Link>
        )}
      </div>
    </section>
  )
}
