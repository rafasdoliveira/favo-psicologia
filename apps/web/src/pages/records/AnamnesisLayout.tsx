import { useEffect, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router-dom'
import { ANAMNESIS_MESSAGES, AUTH_MESSAGES } from '@favo/shared'
import type { Patient } from '@favo/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { ApiRequestError } from '@/lib/api'

interface AnamnesisLayoutProps {
  patient: Patient
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

export function AnamnesisLayout({ patient, titleRef, children }: Readonly<AnamnesisLayoutProps>) {
  // The browser suggests the title as the name of the PDF: never the patient's name (SPEC-010, AC-16)
  useEffect(() => {
    const previous = document.title
    document.title = 'Anamnese'
    return () => {
      document.title = previous
    }
  }, [])

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to={`/patients/${patient.id}`} className="text-sm text-verde hover:underline print:hidden">
        Voltar para o paciente
      </Link>
      <div>
        <h1 ref={titleRef} tabIndex={-1} className="text-lg font-semibold text-slate-900 focus:outline-none">
          Anamnese infantojuvenil
        </h1>
        <p className="text-sm text-slate-600 print:hidden">{patient.displayName}</p>
      </div>
      {children}
    </div>
  )
}

interface AnamnesisLoadingProps {
  patientId: string
  queries: UseQueryResult<unknown>[]
}

/** While what a page needs is not read, or why it could not be. */
export function AnamnesisLoading({ patientId, queries }: Readonly<AnamnesisLoadingProps>) {
  const failed = queries.filter((query) => query.isError)
  if (failed.length === 0) return <p className="text-sm text-slate-500">Carregando...</p>
  const refusal = failed.map((query) => query.error).find((error) => error instanceof ApiRequestError && [403, 404].includes(error.status))
  const [back, label] =
    refusal?.message === ANAMNESIS_MESSAGES.versionNotFound
      ? [`/patients/${patientId}/anamnesis`, 'Ver versão atual']
      : ['/patients', 'Voltar para pacientes']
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
