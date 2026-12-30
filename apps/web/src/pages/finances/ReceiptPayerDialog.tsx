import { useState, type FormEvent } from 'react'
import { AUTH_MESSAGES, formatCpf, RECEIPT_MESSAGES, receiptPayerSchema, validate } from '@favo/shared'
import type { ReceiptPayerOptions, ReceiptPayment } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { LoadFailure } from '@/components/LoadFailure'
import { CheckField } from '@/components/ui/check-field'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button, buttonStyles } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useChoosePayer } from '@/hooks/mutations/useReceiptMutations'
import { useReceiptPayerQuery } from '@/hooks/queries/useReceipts'
import { failureOf } from '@/pages/account/failure'
import { useFocusAfterSaving } from '@/pages/account/useFocusAfterSaving'
import { years } from '@/pages/patients/format'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { payerText } from './receipt-format'

const LEAVE = { description: 'O que você preencheu ainda não foi salvo.', stay: 'Continuar editando' }
/** The patient among the options, where the guardians have their ids. */
const PATIENT = 'patient'

const cpfText = (cpf: string | null | undefined) => (cpf ? formatCpf(cpf) : '')

/** Who pays and the CPFs of one payment (SPEC-029, AC-11 to AC-14). */
export function ReceiptPayerDialog({ payment, onClose }: Readonly<{ payment: ReceiptPayment; onClose: () => void }>) {
  const options = useReceiptPayerQuery(payment.appointmentId)
  const [changed, setChanged] = useState(false)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent unsaved={changed ? LEAVE : null}>
        <DialogHeader>
          <DialogTitle>{payment.situation === 'ready' ? 'Corrigir CPF' : 'Completar CPF'}</DialogTitle>
          <DialogDescription>A Receita pede o CPF de quem paga e o de quem é atendido.</DialogDescription>
        </DialogHeader>
        {options.data ? (
          <PayerForm appointmentId={payment.appointmentId} options={options.data} onChanged={() => setChanged(true)} onSaved={onClose} />
        ) : options.isError ? (
          <LoadFailure onRetry={() => void options.refetch()} />
        ) : (
          <p className="text-sm text-muted">Carregando...</p>
        )}
      </DialogContent>
    </Dialog>
  )
}

interface PayerFormProps {
  appointmentId: string
  options: ReceiptPayerOptions
  onChanged: () => void
  onSaved: () => void
}

function PayerForm({ appointmentId, options, onChanged, onSaved }: Readonly<PayerFormProps>) {
  const save = useChoosePayer(appointmentId)
  const cpfOf = (id: string) => cpfText(options.guardians.find((guardian) => guardian.id === id)?.cpf)
  const [form, setForm] = useState(() => {
    const payer = options.payerId === undefined ? '' : (options.payerId ?? PATIENT)
    return { payer, payerCpf: cpfOf(payer), patientCpf: cpfText(options.patientCpf), useForNext: true }
  })
  const [fields, setFields] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const { form: element, focusAfter } = useFocusAfterSaving(save.isPending)
  const change = (changes: Partial<typeof form>) => {
    setForm({ ...form, ...changes })
    onChanged()
  }
  const refuse = (errors: Record<string, string>, message: string) => {
    setFields(errors)
    setFormError(message)
    focusAfter('refused')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const { payer, ...rest } = form
    const result = validate(receiptPayerSchema, { ...rest, payerId: payer === PATIENT ? null : payer || undefined })
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    setFields({})
    setFormError('')
    save.mutate(result.data, {
      onSuccess: () => {
        notifySuccess(RECEIPT_MESSAGES.payerSaved)
        onSaved()
      },
      onError: (error) => {
        const failure = failureOf(error)
        refuse(failure.fields, failure.message)
      },
    })
  }

  const payers = [
    { value: PATIENT, label: `${options.patientName}, paciente` },
    ...options.guardians.map((guardian) => ({ value: guardian.id, label: payerText(guardian) })),
  ]
  return (
    <form ref={element} onSubmit={handleSubmit} noValidate className="space-y-4">
      <p className="text-sm font-medium text-ink">
        {options.patientName}, {years(options.age)}
      </p>
      <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
        <ChoiceField label="Quem paga" error={fields.payerId}>
          {(props) => <Select {...props} value={form.payer} options={payers} onChange={(payer) => change({ payer, payerCpf: cpfOf(payer) })} />}
        </ChoiceField>
        {form.payer !== PATIENT && (
          <TextField
            label="CPF de quem paga"
            mask="cpf"
            inputMode="numeric"
            autoComplete="off"
            value={form.payerCpf}
            onChange={(event) => change({ payerCpf: event.target.value })}
            error={fields.payerCpf}
          />
        )}
        <TextField
          label="CPF do paciente"
          mask="cpf"
          inputMode="numeric"
          autoComplete="off"
          value={form.patientCpf}
          onChange={(event) => change({ patientCpf: event.target.value })}
          error={fields.patientCpf}
        />
        <CheckField label="Usar nos próximos recibos deste paciente" checked={form.useForNext} onChange={(useForNext) => change({ useForNext })} />
      </fieldset>
      {formError && <FormAlert>{formError}</FormAlert>}
      <DialogFooter>
        <DialogClose className={buttonStyles({ variant: 'outline' })}>Cancelar</DialogClose>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      </DialogFooter>
    </form>
  )
}
