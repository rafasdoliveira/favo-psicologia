import { Link, useParams } from 'react-router-dom'
import { DOCUMENT_MODELS, DOCUMENT_TYPES } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { PatientPageLayout } from '@/pages/patients/PatientPageLayout'
import { RecordLoading } from '@/pages/records/RecordLoading'
import { backToDocuments, newDocumentPath } from './document-paths'

/** `/patients/:id/documents/new`: what each kind is for (SPEC-026, AC-1). */
export function DocumentTypesPage() {
  const { id = '' } = useParams()
  const patient = usePatientQuery(id)
  if (!patient.data) return <RecordLoading patientId={id} queries={[patient]} />
  return (
    <PatientPageLayout patient={patient.data} title="Novo documento" subtitle="Escolha pelo que o documento precisa dizer." back={backToDocuments(id)}>
      <ul className="max-w-3xl divide-y divide-line rounded-xl border border-line bg-surface">
        {DOCUMENT_TYPES.map((type) => {
          const { name, short, description, warning } = DOCUMENT_MODELS[type]
          return (
            <li key={type} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="min-w-0 flex-1 basis-64 space-y-0.5">
                <h2 className="text-base font-semibold text-ink">{name}</h2>
                <p className="text-sm text-body">{description}</p>
                <p className="text-sm text-muted">{warning}</p>
              </div>
              <Link to={`${newDocumentPath(id)}/${type}`} aria-label={`Escrever ${short}`} className={buttonStyles({ variant: 'outline' })}>
                Escrever
              </Link>
            </li>
          )
        })}
      </ul>
    </PatientPageLayout>
  )
}
