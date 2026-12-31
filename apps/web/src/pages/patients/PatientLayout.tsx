import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useParams } from 'react-router-dom'
import { formatPhone, PATIENT_MESSAGES } from '@favo/shared'
import type { Patient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { BackLink } from '@/components/BackLink'
import { LoadFailure } from '@/components/LoadFailure'
import { buttonStyles } from '@/components/ui/index'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { useWayBack } from '@/hooks/useListMemory'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { ApiRequestError } from '@/lib/api'
import { initials } from '@/lib/initials'
import { cn } from '@/lib/utils'
import { BackToPatients } from './BackToPatients'
import { years } from './format'
import { isFillingAnamnesis, TABS } from './patient-paths'

const monthAndYear = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' })

/** `/patients/:id` and its tabs: who the patient is stays at the top while the tabs change below (SPEC-022). */
export function PatientLayout() {
  const { id = '' } = useParams()
  const { pathname, search } = useLocation()
  const patient = usePatientQuery(id)

  if (patient.isPending) return <p className="text-sm text-muted">Carregando...</p>
  if (!patient.data) {
    const notFound = patient.error instanceof ApiRequestError && patient.error.status === 404
    return (
      <div className="space-y-3">
        {notFound ? <FormAlert>{PATIENT_MESSAGES.notFound}</FormAlert> : <LoadFailure onRetry={() => void patient.refetch()} />}
        <BackToPatients />
      </div>
    )
  }
  return (
    <>
      {!isFillingAnamnesis(pathname, search) && <PatientTop patient={patient.data} pathname={pathname} />}
      {/* In the same place with and without the top, so the anamnesis is not built again when it starts to be filled in */}
      <div>
        <Outlet />
      </div>
    </>
  )
}

/** "46 anos. (11) 91234-5670. Em atendimento desde março de 2026.", with what is known (AC-15). */
function summaryOf({ age, phone, active, firstAppointmentAt }: Patient) {
  const since = active && firstAppointmentAt && `Em atendimento desde ${monthAndYear.format(new Date(firstAppointmentAt))}`
  return [years(age), phone && formatPhone(phone), since]
    .filter(Boolean)
    .map((part) => `${part}.`)
    .join(' ')
}

function PatientTop({ patient, pathname }: Readonly<{ patient: Patient; pathname: string }>) {
  const wide = useWideScreen()
  const base = `/patients/${patient.id}`
  const name = useRef<HTMLHeadingElement>(null)
  const schedule = useDrawerLink(`/schedule/new?patientId=${patient.id}`)
  useEffect(() => {
    // The drawer that created the patient gave the focus to the page while it was still loading
    if (document.activeElement === document.querySelector('main')) name.current?.focus()
  }, [])
  return (
    <div className="mb-6 space-y-5 lg:mb-8 lg:space-y-6 print:hidden">
      <BackLink {...useWayBack('/patients')}>Pacientes</BackLink>
      <div className="flex flex-wrap items-center gap-4">
        {wide && (
          <span aria-hidden="true" className="flex h-[4.25rem] w-[4.25rem] shrink-0 items-center justify-center rounded-xl bg-scheduled text-2xl font-bold text-link">
            {initials(patient.displayName)}
          </span>
        )}
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 ref={name} tabIndex={-1} className="page-title min-w-0 break-words focus:outline-none">
              {patient.displayName}
            </h1>
            {!patient.active && <span className="rounded-md bg-subtle px-2 py-0.5 text-sm font-medium text-muted">Inativo</span>}
          </div>
          <p className="mt-1 text-base text-muted">{summaryOf(patient)}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {/* The API only schedules an active patient */}
          {patient.active && (
            <Link {...schedule} className={buttonStyles({ variant: 'outline' })}>
              Agendar
            </Link>
          )}
          <Link to={`${base}/notes/new`} className={buttonStyles()}>
            Escrever evolução
          </Link>
        </div>
      </div>
      <Tabs base={base} pathname={pathname} />
    </div>
  )
}

/** Links and not a `tablist`: each tab is an address, with its own place in the history of the browser. */
function Tabs({ base, pathname }: Readonly<{ base: string; pathname: string }>) {
  const open = useRef<HTMLAnchorElement>(null)
  // On the phone the row scrolls sideways: the open tab is put in sight, without moving the page
  useLayoutEffect(() => {
    const row = open.current?.closest('nav')
    if (row && open.current) row.scrollLeft = open.current.offsetLeft - (row.clientWidth - open.current.offsetWidth) / 2
  }, [pathname])
  const before = useRef(pathname)
  useEffect(() => {
    // A link of a tab to another leaves the screen with its tab: the focus would be lost
    if (before.current !== pathname && document.activeElement === document.body) open.current?.focus({ preventScroll: true })
    before.current = pathname
  }, [pathname])
  return (
    <nav aria-label="Partes da ficha" className="relative -mx-5 overflow-x-auto px-5 lg:mx-0 lg:px-0">
      <ul className="flex w-max min-w-full gap-5 border-b border-line lg:gap-8">
        {TABS.map(({ label, path }) => {
          const isOpen = pathname === base + path
          return (
            <li key={path}>
              <Link
                ref={isOpen ? open : undefined}
                to={base + path}
                aria-current={isOpen ? 'page' : undefined}
                className={cn(
                  '-mb-px block whitespace-nowrap rounded-t-sm border-b-[3px] px-1 pb-3 pt-1 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                  isOpen ? 'border-primary text-link' : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
