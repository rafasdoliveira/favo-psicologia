import { useState } from 'react'
import { addMonths, billingSummaryQuerySchema, formatPeriod, monthPeriod, todayInSaoPaulo, validate } from '@favo/shared'
import { DateRangePicker } from '@/components/ui/date-picker'
import { Button } from '@/components/ui/index'

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export interface Period {
  from: string
  to: string
}

function isPeriod(period: Period) {
  return validate(billingSummaryQuerySchema, period).success
}

/** The period of the URL; what is not valid there falls back to the current month, in Brasília time (AC-2). */
export function readPeriod(params: URLSearchParams) {
  const custom = { from: params.get('from') ?? '', to: params.get('to') ?? '' }
  if (isPeriod(custom)) return { ...custom, month: custom.from.slice(0, 7), custom: true }
  const asked = params.get('month') ?? ''
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && isPeriod(monthPeriod(asked)) ? asked : todayInSaoPaulo().slice(0, 7)
  return { ...monthPeriod(month), month, custom: false }
}

/** The filters of the address that change with a period. */
export type PeriodChange = { month: string | null; from: string | null; to: string | null }

interface PeriodPickerProps {
  period: ReturnType<typeof readPeriod>
  onChange: (change: PeriodChange) => void
}

/** The month, one at a time, or any period; the same for the appointments and the receipts. */
export function PeriodPicker({ period: { from, to, month, custom }, onChange }: Readonly<PeriodPickerProps>) {
  const goToMonth = (step: number) => onChange({ month: addMonths(`${month}-01`, step).slice(0, 7), from: null, to: null })
  return (
    <>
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

      <CustomPeriod current={{ from, to }} startOpen={custom} onApply={(period) => onChange({ month: null, ...period })} />
    </>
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
          <div className="w-full sm:w-80">
            <DateRangePicker name="Período" labels={{ from: 'De', to: 'até' }} value={period} onChange={setPeriod} errorId={error ? 'finances-period-error' : undefined} />
          </div>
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
