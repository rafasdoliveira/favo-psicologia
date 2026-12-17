import { type Ref, useRef, useState } from 'react'
import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import {
  addMonths,
  BILLING_MESSAGES,
  billingSummaryQuerySchema,
  formatPeriod,
  monthPeriod,
  SITUATION_LABELS,
  SITUATIONS,
  todayInSaoPaulo,
  validate,
} from '@favo/shared'
import type { Situation } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { Button, Input, Label, selectStyles } from '@/components/ui/index'
import { useBilledAppointmentsQuery, useBillingSummaryQuery } from '@/hooks/queries/useBilling'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { cn } from '@/lib/utils'
import { BilledAppointments, Totals } from './parts'

const PAGE_SIZE = 50

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

interface Period {
  from: string
  to: string
}

function isPeriod(period: Period) {
  return validate(billingSummaryQuerySchema, period).success
}

/** The period of the URL; what is not valid there falls back to the current month, in Brasília time (AC-2). */
function readPeriod(params: URLSearchParams) {
  const custom = { from: params.get('from') ?? '', to: params.get('to') ?? '' }
  if (isPeriod(custom)) return { ...custom, month: custom.from.slice(0, 7), custom: true }
  const asked = params.get('month') ?? ''
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && isPeriod(monthPeriod(asked)) ? asked : todayInSaoPaulo().slice(0, 7)
  return { ...monthPeriod(month), month, custom: false }
}

function readPage(value: string | null) {
  return value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1
}

/** `/finances`: what was received, what is owed and what is still to come in a period (SPEC-008). */
export function FinancesPage() {
  const [params, setParams] = useSearchParams()
  const { from, to, month, custom } = readPeriod(params)
  const patientId = params.get('patientId') || null
  const situation = SITUATIONS.find((option) => option === params.get('situation'))
  const page = readPage(params.get('page'))

  const summary = useBillingSummaryQuery({ from, to, patientId })
  const list = useBilledAppointmentsQuery({ from, to, patientId, situation, page, size: PAGE_SIZE })
  const patients = usePatientOptions('all')
  const failed = [summary, list, patients].filter((query) => query.isError)

  /** A change of filter goes back to the first page. */
  const go = (changes: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries({ page: null, ...changes })) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace })
  }
  const goToMonth = (step: number) => go({ month: addMonths(`${month}-01`, step).slice(0, 7), from: null, to: null })

  const periodName = custom ? formatPeriod({ from, to }) : monthName.format(new Date(`${from}T00:00:00Z`))

  // Choosing a custom period, still to be applied. Once it is in the URL, the URL says which one is on the screen
  const [choosing, setChoosing] = useState(false)
  if (custom && choosing) setChoosing(false)
  const byDates = custom || choosing
  // Each way of choosing the period takes the button just used away with it, and the focus goes to the other one
  const focusNext = useRef<'dates' | 'month' | null>(null)
  const focusIfNext = (target: 'dates' | 'month') => (element: HTMLElement | null) => {
    if (!element || focusNext.current !== target) return
    focusNext.current = null
    element.focus()
  }
  const chooseDates = () => {
    focusNext.current = 'dates'
    setChoosing(true)
  }
  const chooseMonth = () => {
    focusNext.current = 'month'
    setChoosing(false)
    if (custom) go({ month, from: null, to: null })
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-ink">Financeiro</h1>

      {/* What changes the whole page; "Situação" changes only the list, and stays with it */}
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 rounded-xl border border-line bg-surface p-4">
        {byDates ? (
          <CustomPeriod current={{ from, to }} firstField={focusIfNext('dates')} onApply={(period) => go({ month: null, ...period })} onClose={chooseMonth} />
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-10 w-10" aria-label="Mês anterior" title="Mês anterior" onClick={() => goToMonth(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h2 aria-live="polite" className="min-w-[10.5rem] text-center text-base font-semibold text-ink">
                {periodName}
              </h2>
              <Button variant="outline" size="icon" className="h-10 w-10" aria-label="Próximo mês" title="Próximo mês" onClick={() => goToMonth(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <Button ref={focusIfNext('month')} variant="ghost" onClick={chooseDates}>
              <CalendarRange className="h-4 w-4" />
              Período personalizado
            </Button>
          </div>
        )}
        <div className="w-full space-y-1.5 sm:w-72">
          <Label htmlFor="finances-patient">Filtrar por paciente</Label>
          <select
            id="finances-patient"
            value={patientId ?? ''}
            onChange={(event) => go({ patientId: event.target.value || null })}
            className={cn(selectStyles, 'w-full')}
          >
            <option value="">Todos os pacientes</option>
            {/* Without its option, the select would read "Todos os pacientes" over the totals of one */}
            {patientId && !patients.data?.patients.some((patient) => patient.id === patientId) && (
              <option value={patientId}>Paciente selecionado</option>
            )}
            {patients.data?.patients.map((patient) => (
              <option key={patient.id} value={patient.id}>
                {patient.displayName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {failed.length > 0 && <LoadFailure onRetry={() => failed.forEach((query) => void query.refetch())} />}
      {(summary.isPending || list.isPending) && <p className="text-sm text-muted">Carregando...</p>}
      {byDates && (
        <h2 aria-live="polite" className="text-base font-semibold text-ink">
          {periodName}
        </h2>
      )}
      {summary.data && (
        <div className="space-y-2">
          <Totals summary={summary.data} />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <p>{BILLING_MESSAGES.appointments(summary.data.appointments)}</p>
            {summary.data.withoutFee > 0 && <p>{BILLING_MESSAGES.withoutFee(summary.data.withoutFee)}</p>}
          </div>
        </div>
      )}

      <section aria-labelledby="finances-list" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h2 id="finances-list" className="text-sm font-semibold text-ink">
            Atendimentos
          </h2>
          <div className="flex items-center gap-2">
            <Label htmlFor="finances-situation">Situação</Label>
            <select
              id="finances-situation"
              value={situation ?? ''}
              onChange={(event) => go({ situation: event.target.value || null })}
              className={selectStyles}
            >
              <option value="">Todas</option>
              {SITUATIONS.map((option: Situation) => (
                <option key={option} value={option}>
                  {SITUATION_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {list.isSuccess && list.data.total === 0 && (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
            {situation ? BILLING_MESSAGES.emptySituation : BILLING_MESSAGES.empty}
          </p>
        )}
        {list.data && list.data.total > 0 && (
          <BilledAppointments list={list.data} showPatient onPage={(next, replace) => go({ page: next > 1 ? String(next) : null }, replace)} />
        )}
      </section>
    </div>
  )
}

interface CustomPeriodProps {
  current: Period
  firstField: Ref<HTMLInputElement>
  onApply: (period: Period) => void
  onClose: () => void
}

function CustomPeriod({ current, firstField, onApply, onClose }: Readonly<CustomPeriodProps>) {
  const [period, setPeriod] = useState(current)
  const [error, setError] = useState('')
  // The period changed by another way: the fields follow it. A key would do, but takes the focus away from "Aplicar"
  const [shown, setShown] = useState(current)
  if (shown.from !== current.from || shown.to !== current.to) {
    setShown(current)
    setPeriod(current)
    setError('')
  }

  const apply = () => {
    const result = validate(billingSummaryQuerySchema, period)
    setError(result.success ? '' : (Object.values(result.fields)[0] ?? ''))
    if (result.success) onApply(period)
  }

  return (
    <form
      noValidate
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        apply()
      }}
    >
      {(['from', 'to'] as const).map((field) => (
        <div key={field} className="space-y-1.5">
          <Label htmlFor={`finances-${field}`}>{field === 'from' ? 'De' : 'Até'}</Label>
          <Input
            ref={field === 'from' ? firstField : undefined}
            id={`finances-${field}`}
            type="date"
            value={period[field]}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'finances-period-error' : undefined}
            onChange={(event) => setPeriod({ ...period, [field]: event.target.value })}
          />
        </div>
      ))}
      <Button type="submit">Aplicar</Button>
      <Button type="button" variant="ghost" onClick={onClose}>
        Ver por mês
      </Button>
      {error && (
        <p id="finances-period-error" role="alert" className="w-full text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  )
}
