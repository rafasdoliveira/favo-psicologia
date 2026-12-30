import { Link } from 'react-router-dom'
import { useCareQuery } from '@/hooks/queries/useCare'
import { SectionFailure } from '@/pages/records/SectionFailure'
import { carePath, careStatus } from './care-status'

/** "Acompanhamento" in the page of the patient: how it stands and the way to it (SPEC-025, AC-21). */
export function PatientCare({ patientId }: Readonly<{ patientId: string }>) {
  const query = useCareQuery(patientId)
  return (
    <section aria-labelledby="record-care" className="space-y-2 rounded-xl border border-line bg-surface p-4">
      <h2 id="record-care" className="text-sm font-semibold text-ink">
        Acompanhamento
      </h2>
      {query.isPending && <p className="text-sm text-muted">Carregando...</p>}
      <SectionFailure query={query} />
      {query.data && (
        <p className="flex flex-wrap items-center gap-3 text-sm text-body">
          {careStatus(query.data)}
          <Link to={carePath(patientId)} className="font-medium text-link hover:underline">
            Ver acompanhamento
          </Link>
        </p>
      )}
    </section>
  )
}
