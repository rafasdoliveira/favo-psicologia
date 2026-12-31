import { useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  APPOINTMENT_MESSAGES,
  AUTH_MESSAGES,
  formatDateBr,
  isCharged,
  MISSED_LABELS,
  MISSED_MESSAGES,
  PAYMENT_MESSAGES,
  RECEIPT_MESSAGES,
  saoPauloParts,
  todayInSaoPaulo,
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
import { useWayBack } from '@/hooks/useListMemory'
import { ApiRequestError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { readFailure } from './form-parts'
import { answerText, feeText, hasStarted, typeLabel } from './format'
import { dayTitle } from './grid'
import { MissedDialog } from './MissedDialog'
import { FeeDialog, PayDialog } from './PaymentDialogs'
import { RescheduleDrawer } from './RescheduleDrawer'

const OUTLINE = buttonStyles({ variant: 'outline' })
const LINK = 'inline-block text-base font-semibold text-link hover:underline'

/** To the week or the day as she left it (SPEC-023, AC-18). */
function BackToSchedule() {
  return <BackLink {...useWayBack('/schedule')}>Agenda</BackLink>
}

/** `/schedule/:id`: one appointment (SPEC-005), to reschedule or cancel (SPEC-006), with its fee and payment (SPEC-007) and a miss (SPEC-025), as drawn in SPEC-023. */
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
        <BackToSchedule />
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
  const title = useRef<HTMLHeadingElement>(null)

  // A confirmation left on the screen would read as the result of the new action
  const clearMessages = () => {
    dismissNotices()
    setError('')
  }

  const openForm = (form: typeof open) => {
    clearMessages()
    setOpen(form)
  }
  const saved = (message: string) => {
    notifySuccess(message)
    setOpen(null)
  }
  /** Of a question whose button leaves with what it did. */
  const done = (message: string) => {
    saved(message)
    title.current?.focus()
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
    undo.mutate(undefined, { onSuccess: () => done(PAYMENT_MESSAGES.undone), onError: showFailure })
  }

  const cancelWith = (scope: ChangeScope) => {
    clearMessages()
    cancel.mutate(scope, {
      onSuccess: ({ changed }) => done(APPOINTMENT_MESSAGES.cancelled(changed)),
      onError: showFailure,
    })
  }

  const missWith = (input: MissedData) => {
    clearMessages()
    miss.mutate(input, { onSuccess: () => done(MISSED_MESSAGES.saved), onError: showFailure })
  }
  const undoMissed = () => {
    clearMessages()
    undoMiss.mutate(undefined, { onSuccess: () => done(MISSED_MESSAGES.undone), onError: showFailure })
  }

  const started = hasStarted(appointment)
  const scheduled = appointment.status === 'scheduled'
  const time = `das ${saoPauloParts(appointment.start).time} às ${saoPauloParts(appointment.end).time}`
  return (
    <div className="space-y-5 lg:space-y-6">
      <BackToSchedule />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 ref={title} tabIndex={-1} className="break-words page-title focus:outline-none">
            {appointment.patientName}
          </h1>
          <p className="mt-1 text-base text-muted">
            {dayTitle(saoPauloParts(appointment.start).date, todayInSaoPaulo())}, {time}
          </p>
        </div>
        {scheduled && (
          <div className="flex flex-wrap gap-3">
            {started && !appointment.missed && !appointment.progressNoteId && <MissedDialog appointment={appointment} pending={busy} onChoose={missWith} />}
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
      </div>
      {error && <FormAlert takesFocus>{error}</FormAlert>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23.75rem] lg:gap-12">
        <dl className="text-base">
          <Line label="Tipo" value={typeLabel(appointment)} />
          <Line label="Duração" value={`${appointment.durationMinutes} minutos`} />
          <Line label="Situação" value={situationText(appointment)} />
          {appointment.reminderAnswer && <Line label="Resposta ao lembrete" value={answerText(appointment.reminderAnswer)} />}
          <Line label="Observações" value={appointment.notes ?? '—'} />
        </dl>
        <div className="min-w-0 space-y-4">
          <PaymentCard appointment={appointment}>
            {scheduled && appointment.paymentStatus === 'pending' && (
              <>
                {isCharged(appointment.fee) && (
                  <Button className="bg-warning hover:bg-warning/90" disabled={busy} onClick={() => openForm('payment')}>
                    Marcar como pago
                  </Button>
                )}
                <Button variant="outline" disabled={busy} onClick={() => openForm('fee')}>
                  Alterar valor
                </Button>
              </>
            )}
            {scheduled && appointment.paymentStatus === 'paid' && <UndoPaymentDialog appointment={appointment} pending={busy} onConfirm={undoPayment} />}
          </PaymentCard>
          {started && <NoteCard appointment={appointment} />}
          <Link to={`/patients/${appointment.patientId}`} className={cn(LINK, 'px-5')}>
            Abrir ficha
          </Link>
        </div>
      </div>
      {open === 'reschedule' && (
        <RescheduleDrawer
          appointment={appointment}
          loadCurrent={loadCurrent}
          onSaved={(changed) => saved(APPOINTMENT_MESSAGES.updated(changed))}
          onCancelledMeanwhile={refused}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'fee' && (
        <FeeDialog appointment={appointment} onSaved={(changed) => saved(PAYMENT_MESSAGES.feeUpdated(changed))} onRefused={refused} onClose={() => setOpen(null)} />
      )}
      {open === 'payment' && <PayDialog appointment={appointment} onSaved={() => saved(PAYMENT_MESSAGES.paid)} onRefused={refused} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Line({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 border-b border-line py-4 first:pt-0 lg:grid-cols-[12.5rem_minmax(0,1fr)]">
      <dt className="text-muted">{label}</dt>
      <dd className="whitespace-pre-line text-ink [overflow-wrap:anywhere]">{value}</dd>
    </div>
  )
}

/** What the payment is: a label and the amount, or only that there is none (SPEC-023, AC-19). */
function paymentOf({ status, fee, paymentStatus, paidOn }: Appointment) {
  if (status === 'cancelled') return { label: 'Cancelado', amount: feeText(fee) }
  if (!isCharged(fee)) return { label: 'Pagamento', amount: feeText(fee) }
  if (paymentStatus === 'paid') return { label: paidOn ? `Pago em ${formatDateBr(paidOn)}` : 'Pago', amount: feeText(fee) }
  return { label: 'Pagamento pendente', amount: feeText(fee), pending: true }
}

function PaymentCard({ appointment, children }: Readonly<{ appointment: Appointment; children: ReactNode }>) {
  const { label, amount, pending } = paymentOf(appointment)
  return (
    <section aria-label="Pagamento" className={cn('space-y-3 rounded-xl p-5', pending ? 'bg-warning-soft' : 'bg-canvas')}>
      <div>
        <p className={cn('text-sm font-medium', pending ? 'text-warning' : 'text-muted')}>{label}</p>
        <p className="break-words text-2xl font-bold tracking-[-0.02em] text-ink">{amount}</p>
      </div>
      <div className="flex flex-wrap gap-2 empty:hidden">{children}</div>
    </section>
  )
}

/** The note of the session, or the way to write it (SPEC-011, AC-4); a missed one has none, and the care says it (SPEC-025, AC-11). */
function NoteCard({ appointment }: Readonly<{ appointment: Appointment }>) {
  const { patientId, progressNoteId, missed, needsNote, id } = appointment
  // Of a record that is not hers, the API does not say if there is a note
  if (!missed && !progressNoteId && !needsNote) return null
  const notes = `/patients/${patientId}/notes`
  const card = missed
    ? { title: 'Sem evolução', text: 'A falta já aparece na história do acompanhamento.', to: `/patients/${patientId}/care`, link: 'Ver acompanhamento' }
    : progressNoteId
      ? { title: 'Evolução escrita', to: notes, link: 'Ver evoluções' }
      : { title: 'Falta a evolução', text: 'Escreva a evolução ou registre a falta.', to: `${notes}/new?appointmentId=${id}`, link: 'Escrever evolução' }
  return (
    <section aria-label="Evolução" className="space-y-1 rounded-xl bg-canvas p-5">
      <h2 className="text-lg font-bold text-ink">{card.title}</h2>
      {card.text && <p className="text-base text-body">{card.text}</p>}
      <Link to={card.to} className={LINK}>
        {card.link}
      </Link>
    </section>
  )
}

function situationText({ status, missed }: Pick<Appointment, 'status' | 'missed'>) {
  if (status === 'cancelled') return 'Cancelado'
  return missed ? MISSED_LABELS[missed] : 'Agendado'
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
      question="Desfazer pagamento?"
      description="O atendimento volta a ficar pendente e a data do pagamento é apagada."
      pending={pending}
      actions={[{ label: 'Desfazer pagamento', onConfirm }]}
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
        { label: 'Cancelar somente este', danger: true, onConfirm: () => onConfirm('this') },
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
  /** In red, what cannot be undone. */
  actions: { label: string; danger?: boolean; onConfirm: () => void }[]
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
          {actions.map(({ label, danger, onConfirm }, index) => (
            <AlertDialogAction key={label} className={buttonStyles({ variant: danger ? 'destructive' : index === 0 ? 'default' : 'outline' })} onClick={onConfirm}>
              {label}
            </AlertDialogAction>
          ))}
          <AlertDialogCancel className={OUTLINE}>Voltar</AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
