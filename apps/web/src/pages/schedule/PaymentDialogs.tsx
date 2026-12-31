import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AUTH_MESSAGES, feeChangeSchema, formatDateBr, isCharged, parseFee, paymentSchema, saoPauloParts, todayInSaoPaulo, typedFee, validate } from '@favo/shared'
import type { Appointment, FeeChangeData } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { LEAVE } from '@/components/ui/drawer'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button, buttonStyles } from '@/components/ui/index'
import { useChangeFee, usePay } from '@/hooks/mutations/useAppointmentMutations'
import { useFocusAfterSaving } from '@/pages/account/useFocusAfterSaving'
import { ChoiceField, type Fields, IN_A_SERIES, isConflict, readFailure } from './form-parts'
import { feeText } from './format'

interface PaymentDialogProps {
  appointment: Appointment
  onSaved: (changed: number) => void
  /** Paid or cancelled elsewhere since it was opened: there is nothing left to fill in here. */
  onRefused: (message: string) => void
  onClose: () => void
}

/** What the two forms do with a refused save. */
function useRefusal(pending: boolean, onRefused: (message: string) => void) {
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const { form, focusAfter } = useFocusAfterSaving(pending)
  const show = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
    if (message) focusAfter('refused')
  }
  const fail = (error: unknown) => {
    const failure = readFailure(error)
    if (!('message' in failure)) return show({}, AUTH_MESSAGES.unexpected)
    if (isConflict(error)) return onRefused(failure.message)
    show(failure.fields, failure.message)
  }
  return { fields, formError, show, fail, form }
}

/** "Marina Duarte, 30/12/2026 às 09:00." */
function whoAndWhen({ patientName, start }: Appointment) {
  const { date, time } = saoPauloParts(start)
  return `${patientName}, ${formatDateBr(date)} às ${time}.`
}

/** "Alterar valor": for one of a series, asks whether the following ones change too (SPEC-007, AC-4 to AC-6; SPEC-023, AC-20). */
export function FeeDialog({ appointment, onSaved, onRefused, onClose }: Readonly<PaymentDialogProps>) {
  const change = useChangeFee(appointment.id)
  const { fields, formError, show, fail, form } = useRefusal(change.isPending, onRefused)
  const [fee, setFee] = useState(() => typedFee(appointment.fee))
  // A valid fee waiting for "Somente este" or "Este e os seguintes"
  const [unscoped, setUnscoped] = useState<FeeChangeData | null>(null)

  // Back from the question, whose buttons are gone
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current && !unscoped) form.current?.querySelector('input')?.focus()
    asked.current = unscoped !== null
  }, [unscoped, form])

  const save = (data: FeeChangeData) => {
    setUnscoped(null)
    change.mutate(data, { onSuccess: ({ changed }) => onSaved(changed), onError: fail })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const result = validate(feeChangeSchema, { fee: parseFee(fee), scope: 'this' })
    if (!result.success) return show(result.fields, AUTH_MESSAGES.invalidData)
    show({}, '')
    if (appointment.seriesId) setUnscoped(result.data)
    else save(result.data)
  }

  return (
    <PaymentDialog title="Alterar valor" about={unscoped ? IN_A_SERIES : whoAndWhen(appointment)} unsaved={fee !== typedFee(appointment.fee)} busy={change.isPending} onClose={onClose}>
      {unscoped ? (
        <Scope onChoose={(scope) => save({ ...unscoped, scope })} onBack={() => setUnscoped(null)} />
      ) : (
        <form ref={form} onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextField label="Valor (R$)" inputMode="decimal" value={fee} disabled={change.isPending} onChange={(event) => setFee(event.target.value)} error={fields.fee} />
          <Ending submit="Salvar valor" pending={change.isPending} error={formError} />
        </form>
      )}
    </PaymentDialog>
  )
}

function Scope({ onChoose, onBack }: Readonly<{ onChoose: (scope: FeeChangeData['scope']) => void; onBack: () => void }>) {
  // The button that asked for it gave place to these
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => first.current?.focus(), [])
  return (
    <fieldset aria-label={IN_A_SERIES} className="min-w-0">
      <DialogFooter className="flex-col sm:flex-row">
        <Button ref={first} onClick={() => onChoose('this')}>
          Somente este
        </Button>
        <Button onClick={() => onChoose('following')}>Este e os seguintes</Button>
        <Button variant="outline" onClick={onBack}>
          Voltar
        </Button>
      </DialogFooter>
    </fieldset>
  )
}

/** "Marcar como pago": asks the date, today in Brasília unless it is changed (SPEC-007, AC-8, AC-9, AC-18; SPEC-023, AC-20). */
export function PayDialog({ appointment, onSaved, onRefused, onClose }: Readonly<PaymentDialogProps>) {
  const pay = usePay(appointment.id)
  const { fields, formError, show, fail, form } = useRefusal(pay.isPending, onRefused)
  const [today] = useState(() => todayInSaoPaulo())
  const [paidOn, setPaidOn] = useState(today)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const result = validate(paymentSchema, { paidOn })
    if (!result.success) return show(result.fields, AUTH_MESSAGES.invalidData)
    show({}, '')
    pay.mutate(result.data.paidOn, { onSuccess: ({ changed }) => onSaved(changed), onError: fail })
  }

  return (
    <PaymentDialog
      title="Marcar como pago"
      about={`${whoAndWhen(appointment)}${isCharged(appointment.fee) ? ` ${feeText(appointment.fee)}.` : ''}`}
      unsaved={paidOn !== today}
      busy={pay.isPending}
      onClose={onClose}
    >
      <form ref={form} onSubmit={handleSubmit} noValidate className="space-y-4">
        <ChoiceField label="Data do pagamento" error={fields.paidOn}>
          {(props) => <DatePicker {...props} label="Data do pagamento" value={paidOn} max={todayInSaoPaulo()} disabled={pay.isPending} onChange={setPaidOn} />}
        </ChoiceField>
        <Ending submit="Salvar pagamento" pending={pay.isPending} error={formError} />
      </form>
    </PaymentDialog>
  )
}

interface PaymentDialogFrameProps {
  title: string
  about: string
  unsaved: boolean
  busy: boolean
  onClose: () => void
  children: ReactNode
}

function PaymentDialog({ title, about, unsaved, busy, onClose, children }: Readonly<PaymentDialogFrameProps>) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent unsaved={unsaved ? LEAVE : null} busy={busy}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{about}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function Ending({ submit, pending, error }: Readonly<{ submit: string; pending: boolean; error: string }>) {
  return (
    <>
      {error && <FormAlert>{error}</FormAlert>}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? 'Salvando...' : submit}
        </Button>
        <DialogClose disabled={pending} className={buttonStyles({ variant: 'outline' })}>
          Voltar
        </DialogClose>
      </DialogFooter>
    </>
  )
}
