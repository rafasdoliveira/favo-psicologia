import { Link, useParams } from 'react-router-dom'
import { APPOINTMENT_MESSAGES, AUTH_MESSAGES, formatDateBr, saoPauloParts } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { useAppointmentQuery } from '@/hooks/queries/useAppointments'
import { ApiRequestError } from '@/lib/api'
import { timeRange, typeLabel } from './format'

const backLink = (
  <Link to="/schedule" className="text-sm text-verde hover:underline">
    Voltar para a agenda
  </Link>
)

/** `/schedule/:id`: one appointment; rescheduling and cancelling come with SPEC-006. */
export function AppointmentPage() {
  const { id = '' } = useParams()
  const query = useAppointmentQuery(id)

  if (query.isPending) return <p className="text-sm text-slate-500">Carregando...</p>
  if (query.isError) {
    const notFound = query.error instanceof ApiRequestError && query.error.status === 404
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <FormAlert>{notFound ? APPOINTMENT_MESSAGES.notFound : AUTH_MESSAGES.unexpected}</FormAlert>
        {backLink}
      </div>
    )
  }

  const appointment = query.data
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {backLink}
      <h1 className="text-lg font-semibold text-slate-900">{appointment.patientName}</h1>
      <dl className="grid gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
        <Item label="Data e horário" value={`${formatDateBr(saoPauloParts(appointment.start).date)}, ${timeRange(appointment)}`} />
        <Item label="Tipo" value={typeLabel(appointment)} />
        <Item label="Duração" value={`${appointment.durationMinutes} minutos`} />
        <Item label="Situação" value={appointment.status === 'cancelled' ? 'Cancelado' : 'Agendado'} />
        <Item label="Observações" value={appointment.notes ?? '—'} />
      </dl>
    </div>
  )
}

function Item({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="whitespace-pre-line text-slate-900">{value}</dd>
    </div>
  )
}
