import { Link } from 'react-router-dom'
import { ANAMNESIS_MESSAGES, AUTH_MESSAGES, DOCUMENT_MESSAGES, PROGRESS_NOTE_MESSAGES } from '@favo/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { ApiRequestError } from '@/lib/api'
import { BackToPatients } from '@/pages/patients/BackToPatients'

interface RecordLoadingProps {
  patientId: string
  queries: UseQueryResult<unknown>[]
}

const BACK = 'block text-sm text-link hover:underline'

/** The address and the text of the link, to the closest page of the patient that exists; none when it is the list. */
function wayBack(refusal: string | undefined, patientPath: string) {
  if (refusal === ANAMNESIS_MESSAGES.versionNotFound) return [`${patientPath}/anamnesis`, 'Ver versão atual']
  if (refusal === PROGRESS_NOTE_MESSAGES.notFound) return [`${patientPath}/notes`, 'Ver evoluções']
  if (refusal === DOCUMENT_MESSAGES.notFound) return [`${patientPath}/documents`, 'Ver documentos']
  return []
}

/** While what a page needs is not read, or why it could not be. */
export function RecordLoading({ patientId, queries }: Readonly<RecordLoadingProps>) {
  const failed = queries.filter((query) => query.isError)
  if (failed.length === 0) return <p className="text-sm text-muted">Carregando...</p>
  const refusal = failed.map((query) => query.error).find((error) => error instanceof ApiRequestError && [403, 404].includes(error.status))
  const [back, label] = wayBack(refusal?.message, `/patients/${patientId}`)
  return (
    <div className="space-y-3">
      <FormAlert>{refusal?.message ?? AUTH_MESSAGES.unexpected}</FormAlert>
      {!refusal && (
        <Button variant="outline" onClick={() => failed.forEach((query) => void query.refetch())}>
          Tentar novamente
        </Button>
      )}
      {back ? (
        <Link to={back} className={BACK}>
          {label}
        </Link>
      ) : (
        <BackToPatients className={BACK} />
      )}
    </div>
  )
}
