import type { ComponentProps, ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { BILLING_MESSAGES, formatAmount, SITUATION_LABELS } from '@favo/shared'
import type { BillingAppointment, BillingList, BillingSummary, PageSize, Situation } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import type { ListPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'
import { dateAndTimeRange, feeText } from '@/pages/schedule/format'

const TOTALS = [
  { label: 'Recebido', key: 'received', count: BILLING_MESSAGES.paid },
  { label: 'Pendente', key: 'due', count: BILLING_MESSAGES.appointments },
  { label: 'A realizar', key: 'upcoming', count: BILLING_MESSAGES.appointments },
] as const

/** `counted`: with how many appointments each total adds up. */
export function Totals({ summary, counted = false }: Readonly<{ summary: BillingSummary; counted?: boolean }>) {
  return (
    <dl className="grid gap-3 sm:grid-cols-3 sm:gap-4">
      {TOTALS.map(({ label, key, count }) => (
        <div key={key} className={cn('min-w-0 rounded-xl p-5', key === 'due' ? 'bg-warning-soft' : 'bg-canvas')}>
          <dt className="text-base text-body">{label}</dt>
          <dd className="mt-1 break-words text-2xl font-bold tabular-nums tracking-[-0.02em] text-ink">{formatAmount(summary[key])}</dd>
          {counted && <dd className="mt-1 text-sm text-muted">{count(summary.counts[key])}</dd>}
        </div>
      ))}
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
  return (
    <DataTable
      {...table}
      columns={dueOfPatient ? DUE_COLUMNS : COLUMNS}
      items={billed.data?.appointments}
      idOf={(appointment) => appointment.id}
      query={{ isPending: billed.isPending, isError: billed.isError && !failureShown, refetch: billed.refetch }}
      linkTo={(appointment) => `/schedule/${appointment.id}`}
      linkName={dueOfPatient ? undefined : (appointment) => `${dateAndTimeRange(appointment)}, ${appointment.patientName}`}
      paging={{ list: billed.data, position, loading: billed.isPlaceholderData, onPage, onSize }}
    />
  )
}

const column = columnsOf<BillingAppointment>()
// The date names the row: two sessions of one patient would have the same name
const DATE = column.accessor(dateAndTimeRange, {
  id: 'date',
  header: 'Data e horário',
  meta: { card: 'title', className: 'whitespace-nowrap tabular-nums' },
})
const FEE = column.accessor((appointment) => feeText(appointment.fee), {
  id: 'fee',
  header: 'Valor',
  meta: { align: 'right', card: 'beside', className: 'whitespace-nowrap' },
})
const SITUATION = column.accessor('situation', { header: 'Situação', meta: { card: 'beside' }, cell: (cell) => <SituationBadge situation={cell.getValue()} /> })
const COLUMNS = [
  DATE,
  column.accessor('patientName', { header: 'Paciente', meta: { card: 'plain', className: 'min-w-40 break-words' } }),
  FEE,
  SITUATION,
]
const DUE_COLUMNS = [DATE, SITUATION, FEE]

/** An appointment without a fee, or without charge, has no situation (AC-7). */
function SituationBadge({ situation }: Readonly<{ situation: Situation | null }>) {
  if (!situation) return '—'
  return <span className={cn('whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-medium', situation === 'due' ? 'bg-warning-soft text-warning' : 'bg-subtle text-muted')}>{SITUATION_LABELS[situation]}</span>
}
