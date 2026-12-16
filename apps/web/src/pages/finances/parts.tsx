import { Link } from 'react-router-dom'
import { AUTH_MESSAGES, formatAmount, SITUATION_LABELS } from '@favo/shared'
import type { BillingAppointment, BillingList, BillingSummary } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Paged } from '@/components/Paged'
import { Button } from '@/components/ui/index'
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
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-lg font-semibold text-slate-900">{formatAmount(amount)}</dd>
    </div>
  )
}

/** In place of what did not load: a total of zero would read as nothing to receive (AC-21). */
export function LoadFailure({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div className="space-y-2">
      <FormAlert>{AUTH_MESSAGES.unexpected}</FormAlert>
      <Button variant="outline" onClick={onRetry}>
        Tentar novamente
      </Button>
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
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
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
    <Link to={`/schedule/${appointment.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm hover:bg-slate-50">
      <span className="text-slate-500">{dateAndTimeRange(appointment)}</span>
      {showPatient && <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{appointment.patientName}</span>}
      <span className="ml-auto text-slate-900">{feeText(appointment.fee)}</span>
      {appointment.situation && (
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">{SITUATION_LABELS[appointment.situation]}</span>
      )}
    </Link>
  )
}
