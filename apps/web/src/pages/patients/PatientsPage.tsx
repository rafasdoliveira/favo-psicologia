import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPhone, PATIENT_MESSAGES } from '@favo/shared'
import type { PatientSummary } from '@favo/shared'
import { buttonLink } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { Button, Input, Label } from '@/components/ui/index'
import { usePatientsQuery } from '@/hooks/queries/usePatients'
import { cn } from '@/lib/utils'
import { years } from './format'

const PAGE_SIZES = [25, 50, 100]
const SEARCH_DELAY_MS = 250

export function PatientsPage() {
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [size, setSize] = useState(50)

  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [typed])

  const query = usePatientsQuery({ search, status: showInactive ? 'all' : 'active', size })
  const patients = query.data?.pages.flatMap((page) => page.patients) ?? []

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-900">Pacientes</h1>
        <Link to="/patients/new" className={cn(buttonLink, 'w-auto')}>
          Novo paciente
        </Link>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1 space-y-1.5">
          <Label htmlFor="patient-search">Buscar paciente</Label>
          <Input id="patient-search" type="search" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)} />
          Mostrar inativos
        </label>
        <div className="space-y-1.5">
          <Label htmlFor="patient-page-size">Pacientes por página</Label>
          <select
            id="patient-page-size"
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
          >
            {PAGE_SIZES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>

      {query.isPending && <p className="text-sm text-slate-500">Carregando...</p>}
      {query.isError && <LoadFailure onRetry={() => void query.refetch()} />}
      {query.isSuccess && patients.length === 0 && <EmptyList search={search} />}

      {patients.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {patients.map((patient) => (
            <li key={patient.id}>
              <PatientItem patient={patient} />
            </li>
          ))}
        </ul>
      )}

      {query.hasNextPage && (
        <Button variant="outline" className="w-full" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
          Mostrar mais
        </Button>
      )}
    </div>
  )
}

function PatientItem({ patient }: Readonly<{ patient: PatientSummary }>) {
  const contact = patient.phone
    ? formatPhone(patient.phone)
    : patient.firstGuardian && `Responsável: ${patient.firstGuardian.name} · ${formatPhone(patient.firstGuardian.phone)}`
  return (
    <Link to={`/patients/${patient.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">
          {patient.displayName}
          {!patient.active && (
            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Inativo</span>
          )}
        </p>
        <p className="text-xs text-slate-500">
          {years(patient.age)}
          {contact && ` · ${contact}`}
        </p>
      </div>
    </Link>
  )
}

function EmptyList({ search }: Readonly<{ search: string }>) {
  if (search) return <p className="text-sm text-slate-500">{PATIENT_MESSAGES.noMatch(search)}</p>
  return (
    <div className="space-y-3 rounded-lg border border-dashed border-slate-200 p-6 text-center">
      <p className="text-sm text-slate-600">{PATIENT_MESSAGES.noPatients}</p>
      <Link to="/patients/new" className={cn(buttonLink, 'w-auto px-6')}>
        Cadastrar paciente
      </Link>
    </div>
  )
}
