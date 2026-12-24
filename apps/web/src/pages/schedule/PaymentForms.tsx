import { useState, type FormEvent, type ReactNode } from 'react'
import { AUTH_MESSAGES, feeChangeSchema, parseFee, paymentSchema, todayInSaoPaulo, typedFee, validate } from '@favo/shared'
import type { Appointment, FeeChangeData } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { Button } from '@/components/ui/index'
import { useChangeFee, usePay } from '@/hooks/mutations/useAppointmentMutations'
import { ChoiceField, type Fields, isConflict, readFailure, ScopeQuestion } from './form-parts'

interface PaymentFormProps {
  appointment: Appointment
  onSaved: (changed: number) => void
  /** Paid or cancelled elsewhere since it was opened: there is nothing left to fill in here. */
  onRefused: (message: string) => void
  onClose: () => void
}

/** What the two forms do with a refused save. */
function useRefusal(onRefused: (message: string) => void) {
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const show = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
  }
  const fail = (error: unknown) => {
    const failure = readFailure(error)
    if (!('message' in failure)) return show({}, AUTH_MESSAGES.unexpected)
    if (isConflict(error)) return onRefused(failure.message)
    show(failure.fields, failure.message)
  }
  return { fields, formError, show, fail }
}

/** "Alterar valor": for one of a series, asks whether the following ones change too (SPEC-007, AC-4 to AC-6). */
export function FeeForm({ appointment, onSaved, onRefused, onClose }: Readonly<PaymentFormProps>) {
  const change = useChangeFee(appointment.id)
  const { fields, formError, show, fail } = useRefusal(onRefused)
  const [fee, setFee] = useState(() => typedFee(appointment.fee))
  // A valid fee waiting for "Somente este" or "Este e os seguintes"
  const [unscoped, setUnscoped] = useState<FeeChangeData | null>(null)

  const save = (data: FeeChangeData) => {
    setUnscoped(null)
    change.mutate(data, { onSuccess: ({ changed }) => onSaved(changed), onError: fail })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setUnscoped(null)
    const result = validate(feeChangeSchema, { fee: parseFee(fee), scope: 'this' })
    if (!result.success) return show(result.fields, AUTH_MESSAGES.invalidData)
    show({}, '')
    if (appointment.seriesId) setUnscoped(result.data)
    else save(result.data)
  }

  return (
    <InlineForm label="Alterar valor" submit="Salvar valor" pending={change.isPending} error={formError} onSubmit={handleSubmit} onClose={onClose}>
      <TextField
        label="Valor (R$)"
        inputMode="decimal"
        value={fee}
        disabled={change.isPending}
        onChange={(event) => {
          setFee(event.target.value)
          setUnscoped(null)
        }}
        error={fields.fee}
      />
      {unscoped && <ScopeQuestion onChoose={(scope) => save({ ...unscoped, scope })} />}
    </InlineForm>
  )
}

/** "Marcar como pago": asks the date, today in Brasília unless it is changed (SPEC-007, AC-8, AC-9, AC-18). */
export function PaymentForm({ appointment, onSaved, onRefused, onClose }: Readonly<PaymentFormProps>) {
  const pay = usePay(appointment.id)
  const { fields, formError, show, fail } = useRefusal(onRefused)
  const [paidOn, setPaidOn] = useState(() => todayInSaoPaulo())

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const result = validate(paymentSchema, { paidOn })
    if (!result.success) return show(result.fields, AUTH_MESSAGES.invalidData)
    show({}, '')
    pay.mutate(result.data.paidOn, { onSuccess: ({ changed }) => onSaved(changed), onError: fail })
  }

  return (
    <InlineForm
      label="Marcar como pago"
      submit="Confirmar pagamento"
      pending={pay.isPending}
      error={formError}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <ChoiceField label="Data do pagamento" error={fields.paidOn}>
        {(props) => <DatePicker {...props} label="Data do pagamento" value={paidOn} max={todayInSaoPaulo()} disabled={pay.isPending} onChange={setPaidOn} />}
      </ChoiceField>
    </InlineForm>
  )
}

interface InlineFormProps {
  label: string
  submit: string
  pending: boolean
  error: string
  onSubmit: (event: FormEvent) => void
  onClose: () => void
  children: ReactNode
}

function InlineForm({ label, submit, pending, error, onSubmit, onClose, children }: Readonly<InlineFormProps>) {
  return (
    <form onSubmit={onSubmit} noValidate aria-label={label} className="space-y-4 rounded-xl border border-line bg-surface p-4">
      {children}
      {error && <FormAlert>{error}</FormAlert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Salvando...' : submit}
        </Button>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          Voltar sem salvar
        </Button>
      </div>
    </form>
  )
}
