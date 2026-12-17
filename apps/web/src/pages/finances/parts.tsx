import { Link } from 'react-router-dom'
import { formatAmount, SITUATION_LABELS } from '@favo/shared'
import type { BillingAppointment, BillingList, BillingSummary } from '@favo/shared'
import { Paged } from '@/components/Paged'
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
  /** `replace` when the page left does not exist, so going back does not return to it. */
  onPage: (page: number, replace?: boolean) => void
}

export function BilledAppointments({ list, showPatient = false, onPage }: Readonly<BilledAppointmentsProps>) {
  // A payment may leave the list shorter than the page being read
  return (
    <Paged list={list} onPage={onPage}>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {list.appointments.map((appointment) => (
          <li key={appointment.id}>
            <BilledAppointment appointment={appointment} showPatient={showPatient} />
          </li>
        ))}
      </ul>
    </Paged>
  )
}

function BilledAppointment({ appointment, showPatient }: Readonly<{ appointment: BillingAppointment; showPatient: boolean }>) {
  return (
    <Link to={`/schedule/${appointment.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm hover:bg-canvas">
      <span className="text-muted">{dateAndTimeRange(appointment)}</span>
      {showPatient && <span className="min-w-0 flex-1 truncate font-medium text-ink">{appointment.patientName}</span>}
      <span className="ml-auto text-ink">{feeText(appointment.fee)}</span>
      {appointment.situation && (
        <span className="rounded bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted">{SITUATION_LABELS[appointment.situation]}</span>
      )}
    </Link>
  )
}
