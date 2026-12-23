import { startTransition, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatPhone, PATIENT_MESSAGES } from '@favo/shared'
import type { PatientSummary } from '@favo/shared'
import { buttonLink } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { Paged } from '@/components/Paged'
import { Input, Label, listStyles, rowLinkStyles } from '@/components/ui/index'
import { usePatientsQuery } from '@/hooks/queries/usePatients'
import { useListPosition } from '@/hooks/useListPosition'
import { withPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'
import { years } from './format'

const SEARCH_DELAY_MS = 250

export function PatientsPage() {
  const [params, setParams] = useSearchParams()
  const { position, openPage, openSize } = useListPosition()
  const showInactive = params.get('status') === 'all'
  // Not in the address, as the other filters are: it is the name of a patient, which would stay in the browser's history
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    const next = typed.trim()
    if (next === search) return
    const timer = setTimeout(
      // The router changes the address in a transition: outside of one, the new search would first ask for the old page
      () =>
        startTransition(() => {
          setSearch(next)
          openPage(1, true)
        }),
      SEARCH_DELAY_MS,
    )
    return () => clearTimeout(timer)
  }, [typed, search, openPage])

  const showAll = (all: boolean) =>
    setParams((current) => {
      const next = withPosition(current, { ...position, page: 1 })
      if (all) next.set('status', 'all')
      else next.delete('status')
      return next
    })

  const query = usePatientsQuery({ search, status: showInactive ? 'all' : 'active', ...position })
  const list = query.data

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink">Pacientes</h1>
        <Link to="/patients/new" className={cn(buttonLink, 'w-auto')}>
          Novo paciente
        </Link>
      </div>

      {/* Always the same tree: the search keeps what is being typed while the list under it changes */}
      <Paged list={list ?? { total: 0, page: 1, size: position.size }} position={position} loading={query.isPlaceholderData} onPage={openPage} onSize={openSize}>
        <div className={listStyles}>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 p-4">
            <div className="w-full space-y-1.5 sm:max-w-md">
              <Label htmlFor="patient-search">Buscar paciente</Label>
              <Input id="patient-search" type="search" value={typed} onChange={(event) => setTyped(event.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm text-body sm:h-10">
              <input type="checkbox" checked={showInactive} onChange={(event) => showAll(event.target.checked)} />
              Mostrar inativos
            </label>
          </div>

          {query.isPending && <p className="p-4 text-sm text-muted">Carregando...</p>}
          {query.isError && (
            <div className="p-4">
              <LoadFailure onRetry={() => void query.refetch()} />
            </div>
          )}
          {list?.total === 0 && <EmptyList search={search} />}

          {list && list.total > 0 && (
            <ul className="divide-y divide-line">
              {list.patients.map((patient) => (
                <li key={patient.id}>
                  <PatientItem patient={patient} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </Paged>
    </div>
  )
}

function PatientItem({ patient }: Readonly<{ patient: PatientSummary }>) {
  const contact = patient.phone
    ? formatPhone(patient.phone)
    : patient.firstGuardian && `Responsável: ${patient.firstGuardian.name} · ${formatPhone(patient.firstGuardian.phone)}`
  return (
    <Link to={`/patients/${patient.id}`} className={cn(rowLinkStyles, 'block')}>
      <p className="truncate text-sm font-medium text-ink">
        {patient.displayName}
        {!patient.active && (
          <span className="ml-2 rounded bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted">Inativo</span>
        )}
      </p>
      <p className="text-xs text-muted">
        {years(patient.age)}
        {contact && ` · ${contact}`}
      </p>
    </Link>
  )
}

function EmptyList({ search }: Readonly<{ search: string }>) {
  if (search) return <p className="p-4 text-sm text-muted">{PATIENT_MESSAGES.noMatch(search)}</p>
  return (
    <div className="space-y-3 p-6 text-center">
      <p className="text-sm text-muted">{PATIENT_MESSAGES.noPatients}</p>
      <Link to="/patients/new" className={cn(buttonLink, 'w-auto px-6')}>
        Cadastrar paciente
      </Link>
    </div>
  )
}
