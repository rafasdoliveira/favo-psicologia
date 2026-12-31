import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonths, AUTH_MESSAGES, billingSummaryQuerySchema, formatPeriod, monthPeriod, todayInSaoPaulo, validate } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button, buttonStyles } from '@/components/ui/index'
import { cn } from '@/lib/utils'
import { ChoiceField, type Fields } from '@/pages/schedule/form-parts'
import { monthTitle } from '@/pages/schedule/grid'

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

/** "Dezembro de 2026", "Dezembro" where there is less room, or "01/12/2026 a 15/12/2026" (SPEC-023, AC-22 and AC-23). */
export function periodTitle({ from, to, custom }: ReturnType<typeof readPeriod>, wide: boolean) {
  return custom ? formatPeriod({ from, to }) : monthTitle(from, wide ? null : todayInSaoPaulo())
}

/** The filters of the address that change with a period. */
type PeriodChange = { month: string | null; from: string | null; to: string | null }

interface PeriodProps {
  period: ReturnType<typeof readPeriod>
  onChange: (change: PeriodChange) => void
}

export function MonthArrows({ period: { month }, onChange }: Readonly<PeriodProps>) {
  const goToMonth = (step: number) => onChange({ month: addMonths(`${month}-01`, step).slice(0, 7), from: null, to: null })
  return (
    <>
      <Button variant="soft" size="icon" aria-label="Mês anterior" onClick={() => goToMonth(-1)}>
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </Button>
      <Button variant="soft" size="icon" aria-label="Próximo mês" onClick={() => goToMonth(1)}>
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </Button>
    </>
  )
}

/** "Período personalizado": any two dates, in a dialog that starts from the period shown (SPEC-023, AC-23). */
export function CustomPeriod({ period, onChange, of, className }: Readonly<PeriodProps & { of: 'atendimentos' | 'pagamentos'; className?: string }>) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={cn(buttonStyles({ variant: 'outline' }), className)}>Período personalizado</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Período personalizado</DialogTitle>
          <DialogDescription>Mostra os {of} entre as duas datas.</DialogDescription>
        </DialogHeader>
        <PeriodForm
          shown={{ from: period.from, to: period.to }}
          onApply={(chosen) => {
            setOpen(false)
            onChange({ month: null, ...chosen })
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function PeriodForm({ shown, onApply }: Readonly<{ shown: Period; onApply: (period: Period) => void }>) {
  const [period, setPeriod] = useState(shown)
  const [fields, setFields] = useState<Fields>({})
  const [refusals, setRefusals] = useState(0)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (refusals > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [refusals])

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const result = validate(billingSummaryQuerySchema, period)
    if (result.success) return onApply(period)
    setFields(result.fields)
    setRefusals((count) => count + 1)
  }

  const field = (side: keyof Period, label: string) => (
    <ChoiceField label={label} error={fields[side]}>
      {(props) => <DatePicker {...props} label={label} value={period[side]} onChange={(date) => setPeriod((current) => ({ ...current, [side]: date }))} />}
    </ChoiceField>
  )
  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid items-start gap-3 min-[430px]:grid-cols-2">
        {field('from', 'De')}
        {field('to', 'Até')}
      </div>
      {/* The key makes each refusal a new text to read */}
      {refusals > 0 && <FormAlert key={refusals}>{AUTH_MESSAGES.invalidData}</FormAlert>}
      <DialogFooter>
        <Button type="submit">Aplicar</Button>
        <DialogClose className={buttonStyles({ variant: 'outline' })}>Voltar</DialogClose>
      </DialogFooter>
    </form>
  )
}
