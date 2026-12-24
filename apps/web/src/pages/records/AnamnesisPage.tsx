import { useEffect, useRef } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ANAMNESIS_MESSAGES, ANAMNESIS_MODEL_IDS, ANAMNESIS_MODELS, ANAMNESIS_STATUS_LABELS, formatDateBr, saoPauloParts } from '@favo/shared'
import type { Anamnesis } from '@favo/shared'
import { notifySuccess } from '@/components/ui/sonner'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { AnamnesisCorrection } from './AnamnesisCorrection'
import { AnamnesisForm } from './AnamnesisForm'
import { AnamnesisHistory } from './AnamnesisHistory'
import { AnamnesisLayout } from './AnamnesisLayout'
import { AnamnesisModelChoice } from './AnamnesisModelChoice'
import { AnamnesisRecord } from './AnamnesisRecord'
import { PrintButton } from './PrintButton'
import { RecordLoading } from './RecordLoading'

function statusText({ finishedAt, correctedAt, version }: Anamnesis) {
  if (!finishedAt) return ANAMNESIS_STATUS_LABELS.incomplete
  const day = formatDateBr(saoPauloParts(correctedAt ?? finishedAt).date)
  return correctedAt ? `Versão ${version}, corrigida em ${day}` : `Finalizada em ${day}`
}

/** `/patients/:id/anamnesis`: with the model chosen (SPEC-019), filled in by sections until it is finished, then read (SPEC-009) or corrected (SPEC-010). */
export function AnamnesisPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const patient = usePatientQuery(id)
  const anamnesis = useAnamnesisQuery(id)
  const isFinished = anamnesis.data?.status === 'finished'
  const correcting = isFinished && params.get('edit') === '1'
  // The address only says the model until the first save fixes it
  const model = anamnesis.data?.model ?? ANAMNESIS_MODEL_IDS.find((id) => id === params.get('model'))

  // Reading and correcting are long pages at the same address: each starts from its title
  const title = useRef<HTMLHeadingElement>(null)
  const shown = useRef(correcting)
  const corrected = useRef(false)
  const { refetch } = anamnesis
  useEffect(() => {
    if (shown.current === correcting) return
    shown.current = correcting
    title.current?.focus()
    // Without saving: maybe refused because another tab corrected it, and what is here is no longer the current version
    if (!correcting && !corrected.current) void refetch()
    corrected.current = false
  }, [correcting, refetch])

  // Null while loading, which is not a change
  const choosing = patient.data && anamnesis.isSuccess && anamnesis.isFetchedAfterMount ? !model : null
  const wasChoosing = useRef(choosing)
  useEffect(() => {
    if (choosing === null || choosing === wasChoosing.current) return
    if (wasChoosing.current !== null) {
      title.current?.focus()
      // Maybe refused because another tab started it: what that tab stored opens in place of the choice
      if (choosing) void refetch()
    }
    wasChoosing.current = choosing
  }, [choosing, refetch])

  // The page of the patient leaves its copy, maybe older than what was saved in another device: the form starts
  // only from what this page read
  if (!patient.data || !anamnesis.isSuccess || !anamnesis.isFetchedAfterMount) {
    return <RecordLoading patientId={id} queries={[patient, anamnesis]} />
  }

  const { data } = anamnesis
  if (!model) {
    return (
      <AnamnesisLayout patient={patient.data} title="Anamnese" titleRef={title}>
        <AnamnesisModelChoice
          key={id}
          age={patient.data.age}
          disabled={anamnesis.isFetching}
          onChosen={(chosen) => setParams({ model: chosen })}
        />
      </AnamnesisLayout>
    )
  }
  const layout = { patient: patient.data, title: ANAMNESIS_MODELS[model].title, titleRef: title }
  const record = <AnamnesisRecord patient={patient.data} model={model} content={data} status={statusText(data)} />
  if (isFinished && !correcting) {
    return (
      <AnamnesisLayout {...layout}>
        <div className="flex flex-wrap items-center gap-4 print:hidden">
          <PrintButton disabled={anamnesis.isFetching} />
          {!anamnesis.isFetching && (
            <Link to="?edit=1" className="text-sm font-medium text-primary hover:underline">
              Corrigir respostas
            </Link>
          )}
        </div>
        {record}
        {data.version !== null && data.version > 1 && <AnamnesisHistory patientId={id} current={data.version} onOutdated={refetch} />}
      </AnamnesisLayout>
    )
  }
  return (
    <AnamnesisLayout {...layout}>
      {correcting ? (
        <AnamnesisCorrection
          key={id}
          patientId={id}
          model={model}
          anamnesis={data}
          onCorrected={() => {
            corrected.current = true
            notifySuccess(ANAMNESIS_MESSAGES.corrected)
            setParams({}, { replace: true })
          }}
        />
      ) : (
        <AnamnesisForm
          key={`${id} ${model}`}
          patient={patient.data}
          model={model}
          anamnesis={data}
          onFinished={() => notifySuccess(ANAMNESIS_MESSAGES.finished)}
        />
      )}
      {/* The paper has every section as it is stored, not the fields on the screen */}
      {data.status !== 'not_started' && (
        <div aria-hidden="true" className="hidden print:block">
          {record}
        </div>
      )}
    </AnamnesisLayout>
  )
}
