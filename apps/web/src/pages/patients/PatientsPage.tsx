import { startTransition, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatPhone, PATIENT_MESSAGES } from '@favo/shared'
import type { PatientSummary } from '@favo/shared'
import { buttonLink } from '@/components/auth/AuthLayout'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { Input, Label } from '@/components/ui/index'
import { usePatientsQuery } from '@/hooks/queries/usePatients'
import { useListPosition } from '@/hooks/useListPosition'
import { withPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'
import { phoneOrDash, years } from './format'

const SEARCH_DELAY_MS = 250

export function PatientsPage() {
  const [params, setParams] = useSearchParams()
  const { position, openPage, openSize } = useListPosition()
  const showInactive = params.get('status') === 'all'
  // Not in the address, as the other filters are: it is the name of a patient, which would stay in the browser's history
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const searchField = useRef<HTMLInputElement>(null)

  // The router changes the address in a transition: outside of one, the new search would first ask for the old page
  const searchFor = useCallback(
    (text: string) =>
      startTransition(() => {
        setSearch(text)
        openPage(1, true)
      }),
    [openPage],
  )

  useEffect(() => {
    const next = typed.trim()
    if (next === search) return
    const timer = setTimeout(() => searchFor(next), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [typed, search, searchFor])

  const clearSearch = () => {
    setTyped('')
    searchFor('')
    // The button goes away with the empty list: the focus goes to where the next search starts
    searchField.current?.focus()
  }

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

      <DataTable
        label="Pacientes"
        columns={COLUMNS}
        items={list?.patients}
        idOf={(patient) => patient.id}
        query={query}
        linkTo={(patient) => `/patients/${patient.id}`}
        filters={
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="w-full space-y-1.5 sm:max-w-md">
              <Label htmlFor="patient-search">Buscar paciente</Label>
              <Input ref={searchField} id="patient-search" type="search" value={typed} onChange={(event) => setTyped(event.target.value)} />
            </div>
            <label className="flex items-center min-h-6 gap-2 text-sm text-body sm:h-10">
              <input type="checkbox" checked={showInactive} onChange={(event) => showAll(event.target.checked)} />
              Mostrar inativos
            </label>
          </div>
        }
        empty={
          <div className="space-y-3 py-2 text-center">
            <p>{PATIENT_MESSAGES.noPatients}</p>
            <Link to="/patients/new" className={cn(buttonLink, 'w-auto px-6')}>
              Cadastrar paciente
            </Link>
          </div>
        }
        noMatch={search ? { message: PATIENT_MESSAGES.noMatch(search), clearLabel: 'Limpar busca', onClear: clearSearch } : undefined}
        paging={{ list, position, loading: query.isPlaceholderData, onPage: openPage, onSize: openSize }}
      />
    </div>
  )
}

const column = columnsOf<PatientSummary>()
const COLUMNS = [
  column.accessor('displayName', { header: 'Paciente', meta: { card: 'title' }, cell: (cell) => <PatientName patient={cell.row.original} /> }),
  column.accessor((patient) => years(patient.age), { id: 'age', header: 'Idade', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  column.display({ id: 'phone', header: 'Telefone', meta: { className: 'tabular-nums' }, cell: (cell) => <PatientPhone patient={cell.row.original} /> }),
]

function PatientName({ patient }: Readonly<{ patient: PatientSummary }>) {
  return (
    <>
      {patient.displayName}
      {!patient.active && <span className="ml-2 rounded bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted">Inativo</span>}
    </>
  )
}

/** Of an underage patient without a phone, who to call: the first guardian (AC-4). */
function PatientPhone({ patient }: Readonly<{ patient: PatientSummary }>) {
  const { phone, firstGuardian } = patient
  if (phone || !firstGuardian) return phoneOrDash(phone)
  return (
    <>
      Responsável: {firstGuardian.name} · <span className="whitespace-nowrap">{formatPhone(firstGuardian.phone)}</span>
    </>
  )
}
