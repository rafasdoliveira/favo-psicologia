import type { ComponentProps, ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { BILLING_MESSAGES, formatAmount, formatDateBr, saoPauloParts, SITUATION_LABELS } from '@favo/shared'
import type { BillingAppointment, BillingList, BillingSummary, PageSize, Situation } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { useWideScreen } from '@/hooks/useMediaQuery'
import type { ListPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'
import { dateAndTimeRange, dateAtTime, feeText, shortDay } from '@/pages/schedule/format'

interface TotalProps {
  label: string
  amount: string
  /** How many it adds up. */
  count: string
  /** What waits for her: in the color of what is pending and, on the phone, first and in the whole width. */
  attention?: boolean
}

/** One total of a `<dl>`. The amount is never broken: the cards that do not fit side by side go one below the other (SPEC-023, AC-24). */
export function Total({ label, amount, count, attention = false }: Readonly<TotalProps>) {
  return (
    <div className={cn('min-w-fit flex-1 rounded-xl p-4 lg:p-5', attention ? 'order-first basis-full bg-warning-soft lg:order-none lg:basis-0' : 'basis-0 bg-canvas')}>
      <dt className={cn('text-sm font-medium', attention ? 'text-warning' : 'text-muted')}>{label}</dt>
      <dd className="mt-1 whitespace-nowrap text-xl font-bold tabular-nums tracking-[-0.02em] text-ink lg:text-2xl">{formatAmount(amount)}</dd>
      <dd className="mt-1 text-sm text-body">{count}</dd>
    </div>
  )
}

export const TOTALS_LIST = 'flex flex-wrap gap-3 lg:gap-4'

const TOTALS = [
  { label: 'Recebido', key: 'received' },
  { label: 'Pendente', key: 'due' },
  { label: 'A realizar', key: 'upcoming' },
] as const

/** `ofPatient`: of all time, where "2 atendimentos pagos" is said in full (SPEC-022, AC-24). */
export function Totals({ summary, ofPatient = false }: Readonly<{ summary: BillingSummary; ofPatient?: boolean }>) {
  return (
    <dl className={TOTALS_LIST}>
      {TOTALS.map(({ label, key }) => {
        const countOf = ofPatient && key === 'received' ? BILLING_MESSAGES.paid : BILLING_MESSAGES.appointments
        return <Total key={key} label={label} amount={summary[key]} count={countOf(summary.counts[key])} attention={key === 'due'} />
      })}
    </dl>
  )
}

interface BilledAppointmentsProps {
  label: string
  billed: UseQueryResult<BillingList>
  /** What one patient owes: without the patient, the same in every row. */
  dueOfPatient?: boolean
  /** The page already shows a failure, and trying again there loads the list too. */
  failureShown: boolean
  filters?: ReactNode
  empty: string
  noMatch?: ComponentProps<typeof DataTable>['noMatch']
  position: ListPosition
  onPage: (page: number, replace?: boolean) => void
  onSize: (size: PageSize) => void
}

/** The appointments and what each one owes; the row opens the appointment (AC-8, AC-14). */
export function BilledAppointments({ billed, dueOfPatient = false, failureShown, position, onPage, onSize, ...table }: Readonly<BilledAppointmentsProps>) {
  const wide = useWideScreen()
  const nameOf = ({ start, patientName }: BillingAppointment) => (wide ? `${dayAndTime(start)}, ${patientName}` : `${patientName}, ${dateAtTime(start)}`)
  return (
    <DataTable
      {...table}
      columns={dueOfPatient ? DUE_COLUMNS : COLUMNS}
      items={billed.data?.appointments}
      idOf={(appointment) => appointment.id}
      query={{ isPending: billed.isPending, isError: billed.isError && !failureShown, refetch: billed.refetch }}
      linkTo={(appointment) => `/schedule/${appointment.id}`}
      linkName={dueOfPatient ? undefined : nameOf}
      paging={{ list: billed.data, position, loading: billed.isPlaceholderData, onPage, onSize }}
    />
  )
}

const column = columnsOf<BillingAppointment>()
const FEE = column.accessor((appointment) => feeText(appointment.fee), {
  id: 'fee',
  header: 'Valor',
  meta: { align: 'right', card: 'beside', className: 'whitespace-nowrap' },
})
const SITUATION = column.accessor('situation', { header: 'Situação', meta: { card: 'beside' }, cell: (cell) => <SituationBadge situation={cell.getValue()} /> })
/** In the table the date names the row, and on the phone the patient does (SPEC-023, AC-25). */
const COLUMNS = [
  column.accessor(({ start }) => dayAndTime(start), { id: 'date', header: 'Data e horário', meta: { only: 'table', card: 'title', className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor('patientName', { header: 'Paciente', meta: { only: 'table', className: 'w-full max-w-0 truncate' } }),
  column.accessor('patientName', { id: 'who', header: 'Paciente', meta: { only: 'phone', card: 'title' }, cell: (cell) => <span className="block truncate">{cell.getValue()}</span> }),
  column.accessor(({ start }) => `${shortDay(start)} às ${saoPauloParts(start).time}`, { id: 'when', header: 'Data e horário', meta: { only: 'phone', card: 'plain' } }),
  SITUATION,
  FEE,
]
const DUE_COLUMNS = [
  column.accessor(dateAndTimeRange, { id: 'date', header: 'Data e horário', meta: { card: 'title', className: 'whitespace-nowrap tabular-nums' } }),
  SITUATION,
  FEE,
]

/** "31/12/2026 10:00", in Brasília time. */
function dayAndTime(instant: string) {
  const { date, time } = saoPauloParts(instant)
  return `${formatDateBr(date)} ${time}`
}

const SITUATION_STYLES: Record<Situation, string> = {
  paid: 'bg-subtle text-muted',
  due: 'bg-warning-soft text-warning',
  upcoming: 'bg-scheduled text-ink',
  cancelled: 'bg-subtle text-muted',
}

/** An appointment without a fee, or without charge, has no situation (AC-7). */
export function SituationBadge({ situation }: Readonly<{ situation: Situation | null }>) {
  if (!situation) return '—'
  return <span className={cn('whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-medium', SITUATION_STYLES[situation])}>{SITUATION_LABELS[situation]}</span>
}
