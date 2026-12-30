import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ANAMNESIS_MODELS } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { anamnesisAction } from './anamnesis-action'
import { anamnesisStatusText } from './anamnesis-status'
import { AnamnesisHistory } from './AnamnesisHistory'
import { ANAMNESIS_DOCUMENT_TITLE } from './AnamnesisLayout'
import { AnamnesisRecord } from './AnamnesisRecord'
import { PrintButton } from './PrintButton'
import { SectionFailure } from './SectionFailure'

/** The tab "Anamnese" of the patient: the answers to read or, before it is finished, the way to fill it in (SPEC-022, AC-20). */
export function AnamnesisTab({ arrived }: Readonly<{ arrived: boolean }>) {
  const { id = '' } = useParams()
  const patient = usePatientQuery(id)
  const anamnesis = useAnamnesisQuery(id)
  const { data, isFetching, refetch } = anamnesis
  useDocumentTitle(ANAMNESIS_DOCUMENT_TITLE)

  const title = useRef<HTMLHeadingElement>(null)
  const loaded = data !== undefined
  useEffect(() => {
    if (arrived && loaded) title.current?.focus()
  }, [arrived, loaded])

  if (!patient.data) return null
  if (!data) return anamnesis.isError ? <SectionFailure query={anamnesis} /> : <p className="text-sm text-muted">Carregando...</p>

  const { status, model, version } = data
  const { label, to } = anamnesisAction(id, status)
  const finished = status === 'finished' && model
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h2 ref={title} tabIndex={-1} className="text-xl font-bold tracking-[-0.02em] text-ink focus:outline-none">
          {model ? ANAMNESIS_MODELS[model].title : 'Anamnese'}
        </h2>
        {finished && (
          <div className="flex flex-wrap gap-3 print:hidden">
            <PrintButton disabled={isFetching} />
            {!isFetching && (
              <Link to="?edit=1" className={buttonStyles({ variant: 'soft' })}>
                Corrigir respostas
              </Link>
            )}
          </div>
        )}
      </div>
      {finished ? (
        <>
          <AnamnesisRecord patient={patient.data} model={model} content={data} status={anamnesisStatusText(data)} />
          {version !== null && version > 1 && <AnamnesisHistory patientId={id} current={version} onOutdated={refetch} />}
        </>
      ) : (
        <>
          <p className="text-base text-body">{anamnesisStatusText(data)}</p>
          <Link to={to} className={buttonStyles()}>
            {label}
          </Link>
        </>
      )}
    </div>
  )
}
