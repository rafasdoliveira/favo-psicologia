import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  APPOINTMENT_MESSAGES,
  AUTH_MESSAGES,
  formatDateBr,
  isCharged,
  PAYMENT_MESSAGES,
  PAYMENT_STATUS_LABELS,
  saoPauloParts,
} from '@favo/shared'
import type { Appointment, ChangeScope } from '@favo/shared'
import { FormAlert, Notice } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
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
import { useCancelAppointment, useUndoPayment } from '@/hooks/mutations/useAppointmentMutations'
import { useAppointmentQuery } from '@/hooks/queries/useAppointments'
import { ApiRequestError } from '@/lib/api'
import { readFailure } from './form-parts'
import { feeText, hasStarted, timeRange, typeLabel } from './format'
import { FeeForm, PaymentForm } from './PaymentForms'
import { RescheduleForm } from './RescheduleForm'

const OUTLINE =
  'rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50'
const DANGER = 'rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700'

const backLink = (
  <Link to="/schedule" className="text-sm text-verde hover:underline">
    Voltar para a agenda
  </Link>
)

/** `/schedule/:id`: one appointment (SPEC-005), to reschedule or cancel (SPEC-006), with its fee and payment (SPEC-007). */
export function AppointmentPage() {
  const { id = '' } = useParams()
  const query = useAppointmentQuery(id)

  if (query.isPending) return <p className="text-sm text-slate-500">Carregando...</p>
  // A failure to load it again keeps the appointment on the screen, and what is being typed in its form
  if (!query.data) {
    const notFound = query.error instanceof ApiRequestError && query.error.status === 404
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        {notFound ? <FormAlert>{APPOINTMENT_MESSAGES.notFound}</FormAlert> : <LoadFailure onRetry={() => void query.refetch()} />}
        {backLink}
      </div>
    )
  }

  return <AppointmentDetails key={id} appointment={query.data} />
}

function AppointmentDetails({ appointment }: Readonly<{ appointment: Appointment }>) {
  const cancel = useCancelAppointment(appointment.id)
  const undo = useUndoPayment(appointment.id)
  const busy = cancel.isPending || undo.isPending
  const [open, setOpen] = useState<'reschedule' | 'fee' | 'payment' | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const clearMessages = () => {
    setNotice('')
    setError('')
  }

  const openForm = (form: typeof open) => {
    clearMessages()
    setOpen(form)
  }
  const saved = (message: string) => {
    setNotice(message)
    setOpen(null)
  }
  const refused = (message: string) => {
    setError(message)
    setOpen(null)
  }
  const showFailure = (failure: unknown) => {
    const read = readFailure(failure)
    setError('message' in read ? read.message : AUTH_MESSAGES.unexpected)
  }

  const undoPayment = () => {
    clearMessages()
    undo.mutate(undefined, { onSuccess: () => setNotice(PAYMENT_MESSAGES.undone), onError: showFailure })
  }

  const cancelWith = (scope: ChangeScope) => {
    clearMessages()
    cancel.mutate(scope, {
      onSuccess: ({ changed }) => setNotice(APPOINTMENT_MESSAGES.cancelled(changed)),
      onError: showFailure,
    })
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {backLink}
      <h1 className="text-lg font-semibold text-slate-900">{appointment.patientName}</h1>
      {notice && <Notice>{notice}</Notice>}
      {error && <FormAlert>{error}</FormAlert>}
      {open === 'reschedule' ? (
        <RescheduleForm
          appointment={appointment}
          onSaved={(changed) => saved(APPOINTMENT_MESSAGES.updated(changed))}
          onCancelledMeanwhile={refused}
          onClose={() => setOpen(null)}
        />
      ) : (
        <>
          <dl className="grid gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
            <Item label="Data e horário" value={`${formatDateBr(saoPauloParts(appointment.start).date)}, ${timeRange(appointment)}`} />
            <Item label="Tipo" value={typeLabel(appointment)} />
            <Item label="Duração" value={`${appointment.durationMinutes} minutos`} />
            <Item label="Situação" value={appointment.status === 'cancelled' ? 'Cancelado' : 'Agendado'} />
            <Item label="Valor" value={feeText(appointment.fee)} />
            {isCharged(appointment.fee) && <Item label="Pagamento" value={paymentText(appointment)} />}
            <Item label="Observações" value={appointment.notes ?? '—'} />
          </dl>
          {hasStarted(appointment) && <ProgressNoteLink appointment={appointment} />}
          {open === 'fee' && (
            <FeeForm
              appointment={appointment}
              onSaved={(changed) => saved(PAYMENT_MESSAGES.feeUpdated(changed))}
              onRefused={refused}
              onClose={() => setOpen(null)}
            />
          )}
          {open === 'payment' && (
            <PaymentForm
              appointment={appointment}
              onSaved={() => saved(PAYMENT_MESSAGES.paid)}
              onRefused={refused}
              onClose={() => setOpen(null)}
            />
          )}
          {open === null && appointment.status === 'scheduled' && (
            <div className="flex flex-wrap gap-3">
              {appointment.paymentStatus === 'pending' && isCharged(appointment.fee) && (
                <Button disabled={busy} onClick={() => openForm('payment')}>
                  Marcar como pago
                </Button>
              )}
              {appointment.paymentStatus === 'pending' && (
                <Button variant="outline" disabled={busy} onClick={() => openForm('fee')}>
                  Alterar valor
                </Button>
              )}
              {appointment.paymentStatus === 'paid' && <UndoPaymentDialog pending={busy} onConfirm={undoPayment} />}
              <Button variant="outline" disabled={busy} onClick={() => openForm('reschedule')}>
                Remarcar
              </Button>
              <CancelDialog series={appointment.seriesId !== null} pending={busy} onConfirm={cancelWith} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** The way to write the note of the session, or to the notes when it has one (SPEC-011, AC-4). */
function ProgressNoteLink({ appointment }: Readonly<{ appointment: Appointment }>) {
  const notes = `/patients/${appointment.patientId}/notes`
  const [to, label] = appointment.progressNoteId ? [notes, 'Ver evoluções'] : [`${notes}/new?appointmentId=${appointment.id}`, 'Escrever evolução']
  return (
    <Link to={to} className="inline-block text-sm font-medium text-verde hover:underline">
      {label}
    </Link>
  )
}

function paymentText(appointment: Pick<Appointment, 'paymentStatus' | 'paidOn'>) {
  const label = PAYMENT_STATUS_LABELS[appointment.paymentStatus]
  return appointment.paymentStatus === 'paid' && appointment.paidOn ? `${label} em ${formatDateBr(appointment.paidOn)}` : label
}

function UndoPaymentDialog({ pending, onConfirm }: Readonly<{ pending: boolean; onConfirm: () => void }>) {
  return (
    <ConfirmDialog
      title="Desfazer pagamento"
      description="O atendimento volta a ficar pendente e a data do pagamento é apagada."
      pending={pending}
      actions={[{ label: 'Desfazer', onConfirm }]}
    />
  )
}

interface CancelDialogProps {
  series: boolean
  pending: boolean
  onConfirm: (scope: ChangeScope) => void
}

function CancelDialog({ series, pending, onConfirm }: Readonly<CancelDialogProps>) {
  return (
    <ConfirmDialog
      title="Cancelar atendimento"
      description="O que for cancelado continua na agenda como cancelado e não pode ser reativado."
      pending={pending}
      actions={[
        { label: 'Cancelar somente este', onConfirm: () => onConfirm('this') },
        ...(series ? [{ label: 'Cancelar este e os seguintes', onConfirm: () => onConfirm('following') }] : []),
      ]}
    />
  )
}

interface ConfirmDialogProps {
  /** Also the text of the button that opens it. */
  title: string
  description: string
  pending: boolean
  actions: { label: string; onConfirm: () => void }[]
}

function ConfirmDialog({ title, description, pending, actions }: Readonly<ConfirmDialogProps>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger className={OUTLINE} disabled={pending}>
        {title}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          {actions.map(({ label, onConfirm }) => (
            <AlertDialogAction key={label} className={DANGER} onClick={onConfirm}>
              {label}
            </AlertDialogAction>
          ))}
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
