import { useRef, useState } from 'react'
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
import { useListPosition } from '@/hooks/useListPosition'
import { BilledAppointments, Totals } from './parts'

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

/** `/finances`: what was received, what is owed and what is still to come in a period (SPEC-008). */
export function FinancesPage() {
  const [params, setParams] = useSearchParams()
  const { from, to, month, custom } = readPeriod(params)
  const patientId = params.get('patientId') || null
  const situation = SITUATIONS.find((option) => option === params.get('situation'))
  const { position, openPage, openSize } = useListPosition()

  const summary = useBillingSummaryQuery({ from, to, patientId })
  const list = useBilledAppointmentsQuery({ from, to, patientId, situation, ...position })
  const patients = usePatientOptions('all')
  // A failure of the list alone is shown in it; with another one, a single notice above tries all again
  const failedAbove = summary.isError || patients.isError
  const retry = () => [summary, list, patients].filter((query) => query.isError).forEach((query) => void query.refetch())
  const situationField = useRef<HTMLSelectElement>(null)

  /** A change of filter goes back to the first page. */
  const go = (changes: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries({ page: null, ...changes })) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace })
  }
  const showEverySituation = () => {
    go({ situation: null })
    // The button goes away with the empty list
    situationField.current?.focus()
  }
  const goToMonth = (step: number) => go({ month: addMonths(`${month}-01`, step).slice(0, 7), from: null, to: null })

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-ink">Financeiro</h1>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => goToMonth(-1)}>
          Mês anterior
        </Button>
        <h2 aria-live="polite" className="order-first w-full text-sm font-medium text-body sm:order-none sm:w-auto sm:min-w-[10rem] sm:text-center">
          {custom ? formatPeriod({ from, to }) : monthName.format(new Date(`${from}T00:00:00Z`))}
        </h2>
        <Button variant="outline" onClick={() => goToMonth(1)}>
          Próximo mês
        </Button>
      </div>

      <CustomPeriod current={{ from, to }} startOpen={custom} onApply={(period) => go({ month: null, ...period })} />

      <div className="max-w-full space-y-1.5 sm:max-w-xs">
        <Label htmlFor="finances-patient">Filtrar por paciente</Label>
        <select
          id="finances-patient"
          value={patientId ?? ''}
          onChange={(event) => go({ patientId: event.target.value || null })}
          className={selectStyles}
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

      {failedAbove && <LoadFailure onRetry={retry} />}
      {summary.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {summary.data && (
        <div className="space-y-2">
          <Totals summary={summary.data} />
          <p className="text-sm text-muted">{BILLING_MESSAGES.appointments(summary.data.appointments)}</p>
          {summary.data.withoutFee > 0 && (
            <p className="text-sm text-muted">{BILLING_MESSAGES.withoutFee(summary.data.withoutFee)}</p>
          )}
        </div>
      )}
      {/* Always there: the filter in it is being used while the list changes */}
      <BilledAppointments
        label="Atendimentos do período"
        billed={list}
        failureShown={failedAbove}
        filters={
          <div className="space-y-1.5">
            <Label htmlFor="finances-situation">Situação</Label>
            <select
              ref={situationField}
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
        }
        empty={BILLING_MESSAGES.empty}
        noMatch={
          situation && { message: BILLING_MESSAGES.emptySituation, clearLabel: 'Mostrar todas as situações', onClear: showEverySituation }
        }
        position={position}
        onPage={openPage}
        onSize={openSize}
      />
    </div>
  )
}

interface CustomPeriodProps {
  current: Period
  startOpen: boolean
  onApply: (period: Period) => void
}

function CustomPeriod({ current, startOpen, onApply }: Readonly<CustomPeriodProps>) {
  const [open, setOpen] = useState(startOpen)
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
    <div className="space-y-2">
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        Período personalizado
      </Button>
      {open && (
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
          {error && (
            <p id="finances-period-error" role="alert" className="w-full text-xs text-danger">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  )
}
