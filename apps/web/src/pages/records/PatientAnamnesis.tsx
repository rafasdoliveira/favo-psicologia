import { Link } from 'react-router-dom'
import { ANAMNESIS_STATUS_LABELS } from '@favo/shared'
import type { AnamnesisStatus } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { ApiRequestError } from '@/lib/api'
import { LoadFailure } from '@/pages/finances/parts'

const ACTIONS: Record<AnamnesisStatus, string> = {
  not_started: 'Preencher anamnese',
  incomplete: 'Continuar anamnese',
  finished: 'Ver anamnese',
}

/** "Anamnese" in the page of the patient: where it stands and the way to it (SPEC-009, AC-12). */
export function PatientAnamnesis({ patientId }: Readonly<{ patientId: string }>) {
  const { data, error, isPending, refetch } = useAnamnesisQuery(patientId)
  const refused = error instanceof ApiRequestError && error.status === 403
  return (
    <section aria-labelledby="record-anamnesis" className="space-y-2">
      <h2 id="record-anamnesis" className="text-sm font-semibold text-slate-900">
        Anamnese
      </h2>
      {isPending && <p className="text-sm text-slate-500">Carregando...</p>}
      {refused && <FormAlert>{error.message}</FormAlert>}
      {error && !refused && <LoadFailure onRetry={() => void refetch()} />}
      {data && (
        <p className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
          {ANAMNESIS_STATUS_LABELS[data.status]}
          <Link to={`/patients/${patientId}/anamnesis`} className="font-medium text-verde hover:underline">
            {ACTIONS[data.status]}
          </Link>
        </p>
      )}
    </section>
  )
}
