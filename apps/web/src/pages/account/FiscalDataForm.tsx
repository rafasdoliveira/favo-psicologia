import { useEffect, useState, type FormEvent } from 'react'
import { AUTH_MESSAGES, fiscalDataSchema, formatCpf, RECEIPT_MESSAGES, TAX_REGIME_LABELS, TAX_REGIMES, validate } from '@favo/shared'
import type { FiscalData, TaxRegime } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { LoadFailure } from '@/components/LoadFailure'
import { Button } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useSaveFiscalData } from '@/hooks/mutations/useReceiptMutations'
import { useFiscalDataQuery } from '@/hooks/queries/useReceipts'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { failureOf } from './failure'
import { useFocusAfterSaving } from './useFocusAfterSaving'

const LEAVE = { description: RECEIPT_MESSAGES.fiscalDataLeave, stay: 'Continuar editando' }
const REGIME_OPTIONS = TAX_REGIMES.map((value) => ({ value, label: TAX_REGIME_LABELS[value] }))

interface FiscalDataFormProps {
  /** Told whether there is something typed and not saved. */
  onUnsaved: (unsaved: boolean) => void
}

/** "Dados fiscais": what the receipts of Receita Saúde need from her (SPEC-029, AC-1 and AC-2). */
export function FiscalDataForm({ onUnsaved }: Readonly<FiscalDataFormProps>) {
  const query = useFiscalDataQuery()
  if (query.data) return <Form data={query.data} onUnsaved={onUnsaved} />
  return query.isError ? <LoadFailure onRetry={() => void query.refetch()} /> : <p className="text-sm text-muted">Carregando...</p>
}

function Form({ data, onUnsaved }: Readonly<FiscalDataFormProps & { data: FiscalData }>) {
  const save = useSaveFiscalData()
  // Only what she changed: the rest follows what is stored
  const [typed, setTyped] = useState<{ taxRegime?: TaxRegime; cpf?: string }>({})
  const [fields, setFields] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const { form, focusAfter } = useFocusAfterSaving(save.isPending)
  const stored = data.cpf ? formatCpf(data.cpf) : ''
  const taxRegime = typed.taxRegime ?? data.taxRegime
  const cpf = typed.cpf ?? stored
  const unsaved = taxRegime !== data.taxRegime || cpf !== stored
  useUnsavedChanges(unsaved, LEAVE)
  useEffect(() => {
    onUnsaved(unsaved)
    return () => onUnsaved(false)
  }, [unsaved, onUnsaved])

  const refuse = (errors: Record<string, string>, message: string) => {
    setFields(errors)
    setFormError(message)
    focusAfter('refused')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const result = validate(fiscalDataSchema, { taxRegime, cpf })
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    setFields({})
    setFormError('')
    save.mutate(result.data, {
      onSuccess: () => {
        setTyped({})
        focusAfter('saved')
        notifySuccess(RECEIPT_MESSAGES.fiscalDataSaved)
      },
      onError: (error) => {
        const failure = failureOf(error)
        refuse(failure.fields, failure.message)
      },
    })
  }

  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="space-y-4">
      <fieldset disabled={save.isPending} className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
        <ChoiceField label="Como você atende" error={fields.taxRegime}>
          {(props) => <Select {...props} value={taxRegime ?? ''} options={REGIME_OPTIONS} onChange={(chosen) => setTyped({ ...typed, taxRegime: chosen })} />}
        </ChoiceField>
        {taxRegime !== 'company' && (
          <TextField
            label="Seu CPF"
            mask="cpf"
            inputMode="numeric"
            autoComplete="off"
            value={cpf}
            onChange={(event) => setTyped({ ...typed, cpf: event.target.value })}
            error={fields.cpf}
          />
        )}
      </fieldset>
      <p className="text-sm text-muted">Quem atende por empresa (CNPJ) emite nota fiscal, e a aba Recibos não aparece.</p>
      {formError && <FormAlert>{formError}</FormAlert>}
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? 'Salvando...' : 'Salvar dados fiscais'}
      </Button>
    </form>
  )
}
