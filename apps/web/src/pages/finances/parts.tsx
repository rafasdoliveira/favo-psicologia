import { Link } from 'react-router-dom'
import { formatAmount, SITUATION_LABELS } from '@favo/shared'
import type { BillingAppointment, BillingList, BillingSummary, PageSize } from '@favo/shared'
import { Paged } from '@/components/Paged'
import { listStyles, rowLinkStyles } from '@/components/ui/index'
import type { ListPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'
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
  list: BillingList
  /** Left out in the page of the patient, where it is always the same. */
  showPatient?: boolean
  position: ListPosition
  loading: boolean
  /** `replace` when the page left does not exist, so going back does not return to it. */
  onPage: (page: number, replace?: boolean) => void
  onSize: (size: PageSize) => void
}

// The rows use the columns of the list (subgrid), so each one is as wide as its longest value.
// With the patient there is room for the columns only on a computer; before that a row has two lines
const COLUMNS = {
  withPatient: {
    list: 'max-lg:divide-y-0 lg:grid lg:grid-cols-[auto_minmax(0,1fr)_auto_auto] lg:gap-x-6',
    row: 'lg:col-span-full lg:grid lg:grid-cols-subgrid',
    titles: 'hidden lg:grid',
    link: 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 lg:gap-x-6',
    first: 'order-3 lg:order-none',
  },
  withoutPatient: {
    list: 'grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 sm:gap-x-6',
    row: 'col-span-full grid grid-cols-subgrid',
    titles: 'grid',
    link: '',
    first: '',
  },
}

export function BilledAppointments({ list, showPatient = false, ...paging }: Readonly<BilledAppointmentsProps>) {
  const columns = showPatient ? COLUMNS.withPatient : COLUMNS.withoutPatient
  // A payment may leave the list shorter than the page being read
  return (
    <Paged list={list} {...paging}>
      <div className={cn(listStyles, columns.list)}>
        {/* Each row is a link that already says all of it, so the titles are only for who sees the columns */}
        <div aria-hidden="true" className={cn(columns.row, columns.titles, 'bg-canvas px-4 py-2 text-xs font-medium text-muted')}>
          <span>Data e horário</span>
          {showPatient && <span>Paciente</span>}
          <span className="text-right">Valor</span>
          <span>Situação</span>
        </div>
        <ul className={cn(columns.row, 'divide-y divide-line')}>
          {list.appointments.map((appointment) => (
            <li key={appointment.id} className={columns.row}>
              <BilledAppointment appointment={appointment} showPatient={showPatient} />
            </li>
          ))}
        </ul>
      </div>
    </Paged>
  )
}

function BilledAppointment({ appointment, showPatient }: Readonly<{ appointment: BillingAppointment; showPatient: boolean }>) {
  const columns = showPatient ? COLUMNS.withPatient : COLUMNS.withoutPatient
  return (
    <Link
      to={`/schedule/${appointment.id}`}
      className={cn(rowLinkStyles, 'items-center text-sm', columns.link, columns.row)}
    >
      <span className={cn('tabular-nums text-muted', columns.first, showPatient && !appointment.situation && 'col-span-2 lg:col-span-1')}>{dateAndTimeRange(appointment)}</span>
      {showPatient && <span className="order-1 truncate font-medium text-ink lg:order-none">{appointment.patientName}</span>}
      <span className={cn('text-right tabular-nums text-ink', showPatient && 'order-2 lg:order-none')}>{feeText(appointment.fee)}</span>
      {appointment.situation && (
        <span className={cn('justify-self-end rounded bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted lg:justify-self-start', showPatient && 'order-4 lg:order-none')}>
          {SITUATION_LABELS[appointment.situation]}
        </span>
      )}
    </Link>
  )
}
