import { startTransition, useCallback, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatPhone, PATIENT_MESSAGES } from '@favo/shared'
import type { PatientSummary } from '@favo/shared'
import { buttonLink } from '@/components/auth/AuthLayout'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { Input, Label } from '@/components/ui/index'
import { useHasPatientsQuery, usePatientsQuery } from '@/hooks/queries/usePatients'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { useRememberedSearch } from '@/hooks/useListMemory'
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
  const { search, setSearch, typed, setTyped } = useRememberedSearch()
  const searchField = useRef<HTMLInputElement>(null)
  const newPatient = useDrawerLink('/patients/new')

  // The router changes the address in a transition: outside of one, the new search would first ask for the old page
  const searchFor = useCallback(
    (text: string) =>
      startTransition(() => {
        setSearch(text)
        openPage(1, true)
      }),
    [openPage, setSearch],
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
  // The answer has only the total of the active ones: before saying that there are no patients, it asks for the inactive
  const noneActive = list?.total === 0 && !search && !showInactive
  const hasPatients = useHasPatientsQuery(noneActive)
  const shown = noneActive && !query.isError ? hasPatients : query
  const retry = () => {
    if (query.isError) void query.refetch()
    if (hasPatients.isError) void hasPatients.refetch()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Pacientes</h1>
        <Link {...newPatient} className={cn(buttonLink, 'w-auto')}>
          Novo paciente
        </Link>
      </div>

      <DataTable
        label="Pacientes"
        columns={COLUMNS}
        items={noneActive && hasPatients.data === undefined ? undefined : list?.patients}
        idOf={(patient) => patient.id}
        query={{ isPending: shown.isPending, isError: shown.isError, refetch: retry }}
        linkTo={(patient) => `/patients/${patient.id}`}
        filters={
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="w-full space-y-1.5 sm:max-w-md">
              <Label htmlFor="patient-search">Buscar paciente</Label>
              <Input ref={searchField} id="patient-search" type="search" value={typed} onChange={(event) => setTyped(event.target.value)} />
            </div>
            <label className="flex items-center min-h-6 gap-2 text-sm text-body sm:h-[2.875rem]">
              <input type="checkbox" checked={showInactive} onChange={(event) => showAll(event.target.checked)} />
              Mostrar inativos
            </label>
          </div>
        }
        empty={noneActive && hasPatients.data ? PATIENT_MESSAGES.onlyInactive : (
          <div className="space-y-3 py-2 text-center">
            <p>{PATIENT_MESSAGES.noPatients}</p>
            <Link {...newPatient} className={cn(buttonLink, 'w-auto px-6')}>
              Cadastrar paciente
            </Link>
          </div>
        )}
        noMatch={search ? { message: PATIENT_MESSAGES.noMatch(search), clearLabel: 'Limpar busca', onClear: clearSearch } : undefined}
        paging={{ list, position, loading: query.isPlaceholderData, onPage: openPage, onSize: openSize }}
      />
    </div>
  )
}

const column = columnsOf<PatientSummary>()
const COLUMNS = [
  column.accessor('displayName', { header: 'Paciente', meta: { card: 'title' }, cell: (cell) => <PatientName patient={cell.row.original} /> }),
  column.accessor((patient) => years(patient.age), { id: 'age', header: 'Idade', meta: { only: 'table', className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor(ageAndGuardian, { id: 'summary', header: 'Idade', meta: { card: 'plain', only: 'phone' } }),
  column.display({ id: 'phone', header: 'Telefone', meta: { only: 'table', className: 'tabular-nums' }, cell: (cell) => <PatientPhone patient={cell.row.original} /> }),
]

function PatientName({ patient }: Readonly<{ patient: PatientSummary }>) {
  return (
    <>
      {patient.displayName}
      {!patient.active && <span className="ml-2 rounded bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted">Inativo</span>}
    </>
  )
}

/** On the phone: "10 anos. Responsável: Paula Lima", or only the age (SPEC-022, AC-14). */
function ageAndGuardian({ age, phone, firstGuardian }: PatientSummary) {
  return phone || !firstGuardian ? years(age) : `${years(age)}. Responsável: ${firstGuardian.name}`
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
