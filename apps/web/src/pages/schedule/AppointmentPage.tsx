import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { APPOINTMENT_MESSAGES, AUTH_MESSAGES, formatDateBr, saoPauloParts } from '@favo/shared'
import type { Appointment, ChangeScope } from '@favo/shared'
import { FormAlert, Notice } from '@/components/auth/AuthLayout'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
} from '@/components/ui/index'
import { useCancelAppointment } from '@/hooks/mutations/useAppointmentMutations'
import { useAppointmentQuery } from '@/hooks/queries/useAppointments'
import { ApiRequestError } from '@/lib/api'
import { readFailure } from './form-parts'
import { timeRange, typeLabel } from './format'
import { RescheduleForm } from './RescheduleForm'

const OUTLINE =
  'rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50'
const DANGER = 'rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700'

const backLink = (
  <Link to="/schedule" className="text-sm text-verde hover:underline">
    Voltar para a agenda
  </Link>
)

/** `/schedule/:id`: one appointment (SPEC-005), to reschedule or cancel (SPEC-006). */
export function AppointmentPage() {
  const { id = '' } = useParams()
  const query = useAppointmentQuery(id)

  if (query.isPending) return <p className="text-sm text-slate-500">Carregando...</p>
  // A failure to load it again keeps the appointment on the screen, and what is being typed in its form
  if (!query.data) {
    const notFound = query.error instanceof ApiRequestError && query.error.status === 404
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <FormAlert>{notFound ? APPOINTMENT_MESSAGES.notFound : AUTH_MESSAGES.unexpected}</FormAlert>
        {backLink}
      </div>
    )
  }

  return <AppointmentDetails key={id} appointment={query.data} />
}

function AppointmentDetails({ appointment }: Readonly<{ appointment: Appointment }>) {
  const cancel = useCancelAppointment(appointment.id)
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const clearMessages = () => {
    setNotice('')
    setError('')
  }

  const cancelWith = (scope: ChangeScope) => {
    clearMessages()
    cancel.mutate(scope, {
      onSuccess: ({ changed }) => setNotice(APPOINTMENT_MESSAGES.cancelled(changed)),
      onError: (failure) => {
        const read = readFailure(failure)
        setError('message' in read ? read.message : AUTH_MESSAGES.unexpected)
      },
    })
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {backLink}
      <h1 className="text-lg font-semibold text-slate-900">{appointment.patientName}</h1>
      {notice && <Notice>{notice}</Notice>}
      {error && <FormAlert>{error}</FormAlert>}
      {editing ? (
        <RescheduleForm
          appointment={appointment}
          onSaved={(changed) => {
            setNotice(APPOINTMENT_MESSAGES.updated(changed))
            setEditing(false)
          }}
          onCancelledMeanwhile={(message) => {
            setError(message)
            setEditing(false)
          }}
          onClose={() => setEditing(false)}
        />
      ) : (
        <>
          <dl className="grid gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
            <Item label="Data e horário" value={`${formatDateBr(saoPauloParts(appointment.start).date)}, ${timeRange(appointment)}`} />
            <Item label="Tipo" value={typeLabel(appointment)} />
            <Item label="Duração" value={`${appointment.durationMinutes} minutos`} />
            <Item label="Situação" value={appointment.status === 'cancelled' ? 'Cancelado' : 'Agendado'} />
            <Item label="Observações" value={appointment.notes ?? '—'} />
          </dl>
          {appointment.status === 'scheduled' && (
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={cancel.isPending}
                onClick={() => {
                  clearMessages()
                  setEditing(true)
                }}
              >
                Remarcar
              </Button>
              <CancelDialog series={appointment.seriesId !== null} pending={cancel.isPending} onConfirm={cancelWith} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

interface CancelDialogProps {
  series: boolean
  pending: boolean
  onConfirm: (scope: ChangeScope) => void
}

function CancelDialog({ series, pending, onConfirm }: Readonly<CancelDialogProps>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger className={OUTLINE} disabled={pending}>
        Cancelar atendimento
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancelar atendimento</AlertDialogTitle>
          <AlertDialogDescription>O que for cancelado continua na agenda como cancelado e não pode ser reativado.</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          <AlertDialogAction className={DANGER} onClick={() => onConfirm('this')}>
            Cancelar somente este
          </AlertDialogAction>
          {series && (
            <AlertDialogAction className={DANGER} onClick={() => onConfirm('following')}>
              Cancelar este e os seguintes
            </AlertDialogAction>
          )}
          <AlertDialogCancel className={OUTLINE}>Voltar</AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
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
