import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  APPOINTMENT_MESSAGES,
  AUTH_MESSAGES,
  formatDateBr,
  isCharged,
  MISSED_LABELS,
  MISSED_MESSAGES,
  PAYMENT_MESSAGES,
  PAYMENT_STATUS_LABELS,
  RECEIPT_MESSAGES,
} from '@favo/shared'
import type { Appointment, ChangeScope, MissedData } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { BackLink } from '@/components/BackLink'
import { LoadFailure } from '@/components/LoadFailure'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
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
  buttonStyles,
} from '@/components/ui/index'
import { useCancelAppointment, useMiss, useUndoMiss, useUndoPayment } from '@/hooks/mutations/useAppointmentMutations'
import { useAppointmentQuery } from '@/hooks/queries/useAppointments'
import { ApiRequestError } from '@/lib/api'
import { Item, readFailure, SessionItems } from './form-parts'
import { answerText, feeText, hasStarted } from './format'
import { MissedDialog } from './MissedDialog'
import { FeeForm, PaymentForm } from './PaymentForms'
import { RescheduleForm } from './RescheduleForm'

const OUTLINE = buttonStyles({ variant: 'outline' })
const LINK = 'inline-block text-sm font-medium text-link hover:underline'
const DANGER = buttonStyles({ variant: 'destructive' })

const backLink = <BackLink to="/schedule">Agenda</BackLink>

/** `/schedule/:id`: one appointment (SPEC-005), to reschedule or cancel (SPEC-006), with its fee and payment (SPEC-007) and a miss (SPEC-025). */
export function AppointmentPage() {
  const { id = '' } = useParams()
  const query = useAppointmentQuery(id)

  if (query.isPending) return <p className="text-sm text-muted">Carregando...</p>
  // A failure to load it again keeps the appointment on the screen, and what is being typed in its form
  if (!query.data) {
    const notFound = query.error instanceof ApiRequestError && query.error.status === 404
    return (
      <div className="space-y-3">
        {notFound ? <FormAlert>{APPOINTMENT_MESSAGES.notFound}</FormAlert> : <LoadFailure onRetry={() => void query.refetch()} />}
        {backLink}
      </div>
    )
  }

  // Joins the load that a refused change already started, instead of asking twice
  const loadCurrent = async () => {
    const { data, isError } = await query.refetch({ cancelRefetch: false })
    return isError ? undefined : data
  }
  return <AppointmentDetails key={id} appointment={query.data} loadCurrent={loadCurrent} />
}

interface AppointmentDetailsProps {
  appointment: Appointment
  /** Loads the appointment as it is now; undefined when it fails. */
  loadCurrent: () => Promise<Appointment | undefined>
}

function AppointmentDetails({ appointment, loadCurrent }: Readonly<AppointmentDetailsProps>) {
  const cancel = useCancelAppointment(appointment.id)
  const undo = useUndoPayment(appointment.id)
  const miss = useMiss(appointment.id)
  const undoMiss = useUndoMiss(appointment.id)
  const busy = [cancel, undo, miss, undoMiss].some(({ isPending }) => isPending)
  const [open, setOpen] = useState<'reschedule' | 'fee' | 'payment' | null>(null)
  const [error, setError] = useState('')
  // The form that had the focus closed with the refusal
  const [closedByError, setClosedByError] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)

  // A confirmation left on the screen would read as the result of the new action
  const clearMessages = () => {
    dismissNotices()
    setError('')
    setClosedByError(false)
  }

  const openForm = (form: typeof open) => {
    clearMessages()
    setOpen(form)
  }
  const closeForm = () => {
    setOpen(null)
    // The form that had the focus is gone
    title.current?.focus()
  }
  const saved = (message: string) => {
    notifySuccess(message)
    closeForm()
  }
  const refused = (message: string) => {
    setError(message)
    setClosedByError(true)
    setOpen(null)
  }
  const showFailure = (failure: unknown) => {
    const read = readFailure(failure)
    setError('message' in read ? read.message : AUTH_MESSAGES.unexpected)
  }

  const undoPayment = () => {
    clearMessages()
    undo.mutate(undefined, { onSuccess: () => notifySuccess(PAYMENT_MESSAGES.undone), onError: showFailure })
  }

  const cancelWith = (scope: ChangeScope) => {
    clearMessages()
    cancel.mutate(scope, {
      onSuccess: ({ changed }) => notifySuccess(APPOINTMENT_MESSAGES.cancelled(changed)),
      onError: showFailure,
    })
  }

  const missWith = (input: MissedData) => {
    clearMessages()
    miss.mutate(input, { onSuccess: () => saved(MISSED_MESSAGES.saved), onError: showFailure })
  }
  const undoMissed = () => {
    clearMessages()
    undoMiss.mutate(undefined, { onSuccess: () => saved(MISSED_MESSAGES.undone), onError: showFailure })
  }

  return (
    <div className="space-y-4">
      {backLink}
      <h1 ref={title} tabIndex={-1} className="break-words page-title focus:outline-none">
        {appointment.patientName}
      </h1>
      {error && <FormAlert takesFocus={closedByError}>{error}</FormAlert>}
      {open === 'reschedule' ? (
        <RescheduleForm
          appointment={appointment}
          loadCurrent={loadCurrent}
          onSaved={(changed) => saved(APPOINTMENT_MESSAGES.updated(changed))}
          onCancelledMeanwhile={refused}
          onClose={closeForm}
        />
      ) : (
        <>
          <dl className="grid gap-x-6 gap-y-3 rounded-xl border border-line bg-surface p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <SessionItems appointment={appointment} />
            <Item label="Situação" value={situationText(appointment)} />
            {appointment.reminderAnswer && <Item label="Resposta ao lembrete" value={answerText(appointment.reminderAnswer)} />}
            {appointment.missed && appointment.fee && !isCharged(appointment.fee) ? (
              <Item label="Pagamento" value={PAYMENT_MESSAGES.noCharge} />
            ) : (
              <Item label="Valor" value={feeText(appointment.fee)} />
            )}
            {isCharged(appointment.fee) && <Item label="Pagamento" value={paymentText(appointment)} />}
            <Item label="Observações" value={appointment.notes ?? '—'} />
          </dl>
          {hasStarted(appointment) && (appointment.missed ? <MissedNote patientId={appointment.patientId} /> : <ProgressNoteLink appointment={appointment} />)}
          {open === 'fee' && (
            <FeeForm
              appointment={appointment}
              onSaved={(changed) => saved(PAYMENT_MESSAGES.feeUpdated(changed))}
              onRefused={refused}
              onClose={closeForm}
            />
          )}
          {open === 'payment' && (
            <PaymentForm
              appointment={appointment}
              onSaved={() => saved(PAYMENT_MESSAGES.paid)}
              onRefused={refused}
              onClose={closeForm}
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
              {appointment.paymentStatus === 'paid' && <UndoPaymentDialog appointment={appointment} pending={busy} onConfirm={undoPayment} />}
              {hasStarted(appointment) && !appointment.missed && !appointment.progressNoteId && (
                <MissedDialog appointment={appointment} pending={busy} onChoose={missWith} />
              )}
              {appointment.missed ? (
                <Button variant="outline" disabled={busy} onClick={undoMissed}>
                  Desfazer falta
                </Button>
              ) : (
                <>
                  <Button variant="outline" disabled={busy} onClick={() => openForm('reschedule')}>
                    Remarcar
                  </Button>
                  <CancelDialog appointment={appointment} pending={busy} onConfirm={cancelWith} />
                </>
              )}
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
    <div className="space-y-1 text-sm">
      {!appointment.progressNoteId && <p className="text-body">Escreva a evolução ou registre a falta.</p>}
      <Link to={to} className={LINK}>
        {label}
      </Link>
    </div>
  )
}

/** A missed session has no note: the care of the patient says it (SPEC-025, AC-11). */
function MissedNote({ patientId }: Readonly<{ patientId: string }>) {
  return (
    <div className="space-y-1 text-sm">
      <p className="text-body">A falta já aparece na história do acompanhamento.</p>
      <Link to={`/patients/${patientId}/care`} className={LINK}>
        Ver acompanhamento
      </Link>
    </div>
  )
}

function situationText({ status, missed }: Pick<Appointment, 'status' | 'missed'>) {
  if (status === 'cancelled') return 'Cancelado'
  return missed ? MISSED_LABELS[missed] : 'Agendado'
}

function paymentText(appointment: Pick<Appointment, 'paymentStatus' | 'paidOn'>) {
  const label = PAYMENT_STATUS_LABELS[appointment.paymentStatus]
  return appointment.paymentStatus === 'paid' && appointment.paidOn ? `${label} em ${formatDateBr(appointment.paidOn)}` : label
}

function UndoPaymentDialog({ appointment, pending, onConfirm }: Readonly<{ appointment: Appointment; pending: boolean; onConfirm: () => void }>) {
  // Receita does not know of what is undone here (SPEC-029, AC-23)
  if (appointment.receiptIssued) {
    return (
      <ConfirmDialog
        title="Desfazer pagamento"
        question={`Desfazer o pagamento de ${appointment.patientName}?`}
        description={RECEIPT_MESSAGES.undoIssued}
        pending={pending}
        actions={[{ label: 'Desfazer pagamento', onConfirm }]}
      />
    )
  }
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
  appointment: Appointment
  pending: boolean
  onConfirm: (scope: ChangeScope) => void
}

/** Receita does not know of what is cancelled here, in this one or in the following ones (SPEC-029, AC-23). */
function issuedReceipts({ receiptIssued, followingReceiptsIssued }: Appointment) {
  if (followingReceiptsIssued > 0) return ` ${RECEIPT_MESSAGES.cancelIssuedFollowing(receiptIssued, followingReceiptsIssued)}`
  return receiptIssued ? ` ${RECEIPT_MESSAGES.cancelIssued}` : ''
}

function CancelDialog({ appointment, pending, onConfirm }: Readonly<CancelDialogProps>) {
  return (
    <ConfirmDialog
      title="Cancelar atendimento"
      description={`O que for cancelado continua na agenda como cancelado e não pode ser reativado.${issuedReceipts(appointment)}`}
      pending={pending}
      actions={[
        { label: 'Cancelar somente este', onConfirm: () => onConfirm('this') },
        ...(appointment.seriesId !== null ? [{ label: 'Cancelar este e os seguintes', onConfirm: () => onConfirm('following') }] : []),
      ]}
    />
  )
}

interface ConfirmDialogProps {
  /** Also the text of the button that opens it. */
  title: string
  /** The title of the window, when it is not the same. */
  question?: string
  description: string
  pending: boolean
  actions: { label: string; onConfirm: () => void }[]
}

function ConfirmDialog({ title, question = title, description, pending, actions }: Readonly<ConfirmDialogProps>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger className={OUTLINE} disabled={pending}>
        {title}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{question}</AlertDialogTitle>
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
