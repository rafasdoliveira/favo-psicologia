import { useEffect, useRef, useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ANAMNESIS_MESSAGES, ANAMNESIS_MODEL_IDS, ANAMNESIS_MODELS } from '@favo/shared'
import { notifySuccess } from '@/components/ui/sonner'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { isFillingAnamnesis } from '@/pages/patients/patient-paths'
import { AnamnesisCorrection } from './AnamnesisCorrection'
import { AnamnesisForm } from './AnamnesisForm'
import { AnamnesisLayout } from './AnamnesisLayout'
import { AnamnesisModelChoice } from './AnamnesisModelChoice'
import { AnamnesisRecord } from './AnamnesisRecord'
import { AnamnesisTab } from './AnamnesisTab'
import { anamnesisStatusText } from './anamnesis-status'
import { RecordLoading } from './RecordLoading'

/** `/patients/:id/anamnesis`: the tab of the patient or, with `model`, `section` or `edit`, the page where it is filled in. */
export function AnamnesisPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const filling = isFillingAnamnesis('/anamnesis', params.toString())
  // From one to the other the address of the page is the same: each starts from its title
  const [first] = useState(filling)
  const [moved, setMoved] = useState(false)
  if (filling !== first && !moved) setMoved(true)
  return filling ? <AnamnesisFilling key={id} arrived={moved} /> : <AnamnesisTab key={id} arrived={moved} />
}

/** With the model chosen (SPEC-019), filled in by sections until it is finished (SPEC-009), or corrected (SPEC-010). */
function AnamnesisFilling({ arrived }: Readonly<{ arrived: boolean }>) {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const patient = usePatientQuery(id)
  const anamnesis = useAnamnesisQuery(id)
  const { refetch } = anamnesis
  // The tab leaves its copy, maybe older than what was saved in another device: the form starts only from what this page read
  const ready = patient.data !== undefined && anamnesis.isSuccess && anamnesis.isFetchedAfterMount
  // The address only says the model until the first save fixes it
  const model = anamnesis.data?.model ?? ANAMNESIS_MODEL_IDS.find((option) => option === params.get('model'))

  const title = useRef<HTMLHeadingElement>(null)
  // Null while loading, which is not a change
  const choosing = ready ? !model : null
  const wasChoosing = useRef<boolean | null>(null)
  useEffect(() => {
    if (choosing === null || choosing === wasChoosing.current) return
    if (arrived || wasChoosing.current !== null) title.current?.focus()
    // Maybe refused because another tab started it: what that tab stored opens in place of the choice
    if (choosing && wasChoosing.current === false) void refetch()
    wasChoosing.current = choosing
  }, [choosing, arrived, refetch])

  if (!patient.data || !anamnesis.isSuccess || !anamnesis.isFetchedAfterMount) {
    return <RecordLoading patientId={id} queries={[patient, anamnesis]} />
  }

  const { data } = anamnesis
  if (!model) {
    return (
      <AnamnesisLayout patient={patient.data} title="Anamnese" titleRef={title}>
        <AnamnesisModelChoice age={patient.data.age} disabled={anamnesis.isFetching} onChosen={(chosen) => setParams({ model: chosen })} />
      </AnamnesisLayout>
    )
  }
  const correcting = params.get('edit') === '1'
  // Finished, here or in another tab, there is nothing left to fill in
  if (data.status === 'finished' && !correcting) return <Navigate to={`/patients/${id}/anamnesis`} replace />

  // The paper has every section as it is stored, not the fields on the screen
  const paper = data.status !== 'not_started' && (
    <div aria-hidden="true" className="hidden print:block">
      <AnamnesisRecord patient={patient.data} model={model} content={data} status={anamnesisStatusText(data)} />
    </div>
  )
  if (data.status === 'finished') {
    return (
      <AnamnesisLayout patient={patient.data} title={ANAMNESIS_MODELS[model].title} titleRef={title}>
        <AnamnesisCorrection
          patientId={id}
          model={model}
          anamnesis={data}
          onCorrected={() => {
            notifySuccess(ANAMNESIS_MESSAGES.corrected)
            setParams({}, { replace: true })
          }}
        />
        {paper}
      </AnamnesisLayout>
    )
  }
  return (
    <AnamnesisForm
      key={model}
      patient={patient.data}
      model={model}
      anamnesis={data}
      titleRef={title}
      onFinished={() => notifySuccess(ANAMNESIS_MESSAGES.finished)}
    >
      {paper}
    </AnamnesisForm>
  )
}
