import type { ComponentProps, ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { formatAmount, SITUATION_LABELS } from '@favo/shared'
import type { BillingAppointment, BillingList, BillingSummary, PageSize, Situation } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import type { ListPosition } from '@/lib/page-param'
import { dateAndTimeRange, feeText } from '@/pages/schedule/format'

export function Totals({ summary }: Readonly<{ summary: BillingSummary }>) {
  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      <Total label="Recebido" amount={summary.received} />
      <Total label="Pendente" amount={summary.due} />
      <Total label="A realizar" amount={summary.upcoming} />
    </dl>
  )
}

function Total({ label, amount }: Readonly<{ label: string; amount: string }>) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold text-ink">{formatAmount(amount)}</dd>
    </div>
  )
}

interface BilledAppointmentsProps {
  label: string
  billed: UseQueryResult<BillingList>
  /** What one patient owes: without the patient and the situation, the same in every row. */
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
  meta: { align: 'right', className: 'whitespace-nowrap' },
})
const COLUMNS = [
  DATE,
  column.accessor('patientName', { header: 'Paciente', meta: { card: 'subtitle', className: 'min-w-40 break-words' } }),
  FEE,
  column.accessor('situation', { header: 'Situação', cell: (cell) => <SituationBadge situation={cell.getValue()} /> }),
]
// All of them are pending, as the title above the list says
const DUE_COLUMNS = [DATE, FEE]

/** An appointment without a fee, or without charge, has no situation (AC-7). */
function SituationBadge({ situation }: Readonly<{ situation: Situation | null }>) {
  if (!situation) return '—'
  return <span className="whitespace-nowrap rounded bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted">{SITUATION_LABELS[situation]}</span>
}
