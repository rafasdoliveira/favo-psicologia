import { Link, useParams } from 'react-router-dom'
import { ANAMNESIS_MODELS, formatDateBr, saoPauloParts } from '@favo/shared'
import type { AnamnesisVersion } from '@favo/shared'
import { useAnamnesisVersionQuery } from '@/hooks/queries/useAnamnesis'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { AnamnesisLayout } from './AnamnesisLayout'
import { RecordLoading } from './RecordLoading'
import { AnamnesisRecord } from './AnamnesisRecord'
import { PrintButton } from './PrintButton'

function statusText({ number, savedAt, replacedAt }: AnamnesisVersion) {
  const day = formatDateBr(saoPauloParts(replacedAt ?? savedAt).date)
  return replacedAt ? `Versão ${number}, substituída em ${day}` : `Versão ${number}, salva em ${day}`
}

/** `/patients/:id/anamnesis/versions/:number`: one version, only to read (SPEC-010, AC-9). */
export function AnamnesisVersionPage() {
  const { id = '', number = '' } = useParams()
  const patient = usePatientQuery(id)
  const version = useAnamnesisVersionQuery(id, number)
  if (!patient.data || !version.data) return <RecordLoading patientId={id} queries={[patient, version]} />

  const { data } = version
  return (
    <AnamnesisLayout patient={patient.data} title={ANAMNESIS_MODELS[data.model].title}>
      <div className="space-y-3 text-sm text-body print:hidden">
        {data.replacedAt && (
          <p>
            Você está vendo a versão {data.number}, substituída em {formatDateBr(saoPauloParts(data.replacedAt).date)}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <PrintButton />
          <Link to={`/patients/${id}/anamnesis`} className="font-medium text-primary hover:underline">
            Ver versão atual
          </Link>
        </div>
      </div>
      <AnamnesisRecord patient={patient.data} model={data.model} content={data} status={statusText(data)} />
    </AnamnesisLayout>
  )
}
