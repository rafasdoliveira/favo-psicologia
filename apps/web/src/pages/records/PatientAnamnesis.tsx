import { Link } from 'react-router-dom'
import { ANAMNESIS_MODELS, ANAMNESIS_STATUS_LABELS } from '@favo/shared'
import type { Anamnesis, AnamnesisStatus } from '@favo/shared'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { SectionFailure } from './SectionFailure'

const ACTIONS: Record<AnamnesisStatus, string> = {
  not_started: 'Preencher anamnese',
  incomplete: 'Continuar anamnese',
  finished: 'Ver anamnese',
}

function statusText({ status, model }: Anamnesis) {
  const label = ANAMNESIS_STATUS_LABELS[status]
  return model ? `${label} · ${ANAMNESIS_MODELS[model].name}` : label
}

/** "Anamnese" in the page of the patient: where it stands and the way to it (SPEC-009, AC-12). */
export function PatientAnamnesis({ patientId }: Readonly<{ patientId: string }>) {
  const query = useAnamnesisQuery(patientId)
  const { data, isPending } = query
  return (
    <section aria-labelledby="record-anamnesis" className="space-y-2 rounded-xl border border-line bg-surface p-4">
      <h2 id="record-anamnesis" className="text-sm font-semibold text-ink">
        Anamnese
      </h2>
      {isPending && <p className="text-sm text-muted">Carregando...</p>}
      <SectionFailure query={query} />
      {data && (
        <p className="flex flex-wrap items-center gap-3 text-sm text-body">
          {statusText(data)}
          <Link to={`/patients/${patientId}/anamnesis`} className="font-medium text-primary hover:underline">
            {ACTIONS[data.status]}
          </Link>
        </p>
      )}
    </section>
  )
}
