import { Link } from 'react-router-dom'
import { ANAMNESIS_MESSAGES, AUTH_MESSAGES, PROGRESS_NOTE_MESSAGES } from '@favo/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { ApiRequestError } from '@/lib/api'

interface RecordLoadingProps {
  patientId: string
  queries: UseQueryResult<unknown>[]
}

/** The address and the text of the link, to the closest page that exists. */
function wayBack(refusal: string | undefined, patientPath: string) {
  if (refusal === ANAMNESIS_MESSAGES.versionNotFound) return [`${patientPath}/anamnesis`, 'Ver versão atual']
  if (refusal === PROGRESS_NOTE_MESSAGES.notFound) return [`${patientPath}/notes`, 'Ver evoluções']
  return ['/patients', 'Voltar para pacientes']
}

/** While what a page needs is not read, or why it could not be. */
export function RecordLoading({ patientId, queries }: Readonly<RecordLoadingProps>) {
  const failed = queries.filter((query) => query.isError)
  if (failed.length === 0) return <p className="text-sm text-slate-500">Carregando...</p>
  const refusal = failed.map((query) => query.error).find((error) => error instanceof ApiRequestError && [403, 404].includes(error.status))
  const [back, label] = wayBack(refusal?.message, `/patients/${patientId}`)
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <FormAlert>{refusal?.message ?? AUTH_MESSAGES.unexpected}</FormAlert>
      {!refusal && (
        <Button variant="outline" onClick={() => failed.forEach((query) => void query.refetch())}>
          Tentar novamente
        </Button>
      )}
      <Link to={back} className="block text-sm text-verde hover:underline">
        {label}
      </Link>
    </div>
  )
}
