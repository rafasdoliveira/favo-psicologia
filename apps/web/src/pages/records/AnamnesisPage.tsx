import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ANAMNESIS_MESSAGES, AUTH_MESSAGES } from '@favo/shared'
import { FormAlert, Notice } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { ApiRequestError } from '@/lib/api'
import { AnamnesisForm } from './AnamnesisForm'
import { AnamnesisRecord } from './AnamnesisRecord'

/** `/patients/:id/anamnesis`: filled in by sections until it is finished, then read (SPEC-009). */
export function AnamnesisPage() {
  const { id = '' } = useParams()
  const patient = usePatientQuery(id)
  const anamnesis = useAnamnesisQuery(id)
  const [notice, setNotice] = useState('')

  // The page of the patient leaves its copy, maybe older than what was saved in another device: the form starts
  // only from what this page read
  if (patient.data && anamnesis.isSuccess && anamnesis.isFetchedAfterMount) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <Link to={`/patients/${id}`} className="text-sm text-verde hover:underline">
          Voltar para o paciente
        </Link>
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Anamnese infantojuvenil</h1>
          <p className="text-sm text-slate-600">{patient.data.displayName}</p>
        </div>
        {notice && <Notice>{notice}</Notice>}
        {anamnesis.data.status === 'finished' ? (
          <AnamnesisRecord patient={patient.data} anamnesis={anamnesis.data} />
        ) : (
          <AnamnesisForm
            key={id}
            patient={patient.data}
            anamnesis={anamnesis.data}
            onFinished={() => setNotice(ANAMNESIS_MESSAGES.finished)}
          />
        )}
      </div>
    )
  }

  const failed = [patient, anamnesis].filter((query) => query.isError)
  if (failed.length === 0) return <p className="text-sm text-slate-500">Carregando...</p>
  const refusal = failed.map((query) => query.error).find((error) => error instanceof ApiRequestError && [403, 404].includes(error.status))
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <FormAlert>{refusal?.message ?? AUTH_MESSAGES.unexpected}</FormAlert>
      {!refusal && (
        <Button variant="outline" onClick={() => failed.forEach((query) => void query.refetch())}>
          Tentar novamente
        </Button>
      )}
      <Link to="/patients" className="block text-sm text-verde hover:underline">
        Voltar para pacientes
      </Link>
    </div>
  )
}
