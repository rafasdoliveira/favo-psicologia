import {
  CARE_FREQUENCIES,
  CARE_FREQUENCY_LABELS,
  CARE_MESSAGES,
  CARE_MODALITIES,
  CARE_MODALITY_LABELS,
  CONTRACT_FORM_LABELS,
  CONTRACT_FORMS,
  contractSchema,
  currentVersion,
  parseFee,
  todayInSaoPaulo,
  typedFee,
  validate,
} from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { useSaveContract } from '@/hooks/mutations/useCareMutations'
import { ChoiceField } from '@/pages/schedule/form-parts'
import type { CareFormProps } from './CareFormPage'
import { FormShell, optionsOf, useSaveForm } from './form-shell'

const CHARGED = [
  { value: 'yes', label: 'É cobrada' },
  { value: 'no', label: 'Não é cobrada' },
] as const

/** The first version, or the next one over the current (SPEC-025, AC-2, AC-6). */
export function ContractForm({ patientId, care, onSaved, onClose }: Readonly<CareFormProps>) {
  const current = currentVersion(care.contracts)
  const { form, change, fields, formError, submit, pending } = useSaveForm({
    initial: () => ({
      version: current?.version ?? 0,
      form: current?.form ?? 'written',
      date: current?.date ?? todayInSaoPaulo(),
      fee: typedFee(current?.fee ?? null),
      frequency: current?.frequency ?? 'weekly',
      modality: current?.modality ?? 'in_person',
      missedCharged: current?.missedCharged ?? true,
      notice: current ? (current.notice ?? '') : '24 horas antes',
      other: current?.other ?? '',
    }),
    check: (typed) => validate(contractSchema, { ...typed, fee: parseFee(typed.fee) }),
    mutation: useSaveContract(patientId),
    onSaved: () => onSaved(CARE_MESSAGES.contractSaved),
  })
  return (
    <FormShell submitLabel={current ? 'Salvar nova versão' : 'Salvar contrato'} pending={pending} formError={formError} onSubmit={submit} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField label="Forma" error={fields.form}>
          {(props) => <Select {...props} value={form.form} options={optionsOf(CONTRACT_FORMS, CONTRACT_FORM_LABELS)} onChange={(value) => change({ form: value })} />}
        </ChoiceField>
        <ChoiceField label="Data" error={fields.date}>
          {(props) => <DatePicker {...props} label="Data" value={form.date} max={todayInSaoPaulo()} onChange={(date) => change({ date })} />}
        </ChoiceField>
        <TextField label="Valor da sessão (R$)" inputMode="decimal" value={form.fee} onChange={(event) => change({ fee: event.target.value })} error={fields.fee} />
        <ChoiceField label="Frequência" error={fields.frequency}>
          {(props) => (
            <Select {...props} value={form.frequency} options={optionsOf(CARE_FREQUENCIES, CARE_FREQUENCY_LABELS)} onChange={(frequency) => change({ frequency })} />
          )}
        </ChoiceField>
        <ChoiceField label="Atendimento" error={fields.modality}>
          {(props) => <Select {...props} value={form.modality} options={optionsOf(CARE_MODALITIES, CARE_MODALITY_LABELS)} onChange={(modality) => change({ modality })} />}
        </ChoiceField>
        <ChoiceField label="Falta sem aviso" error={fields.missedCharged}>
          {(props) => <Select {...props} value={form.missedCharged ? 'yes' : 'no'} options={CHARGED} onChange={(value) => change({ missedCharged: value === 'yes' })} />}
        </ChoiceField>
        <TextField label="Aviso para desmarcar" value={form.notice} onChange={(event) => change({ notice: event.target.value })} error={fields.notice} />
      </div>
      <ChoiceField label="Outros combinados" error={fields.other} hint="Se for online: recursos usados e proteção do sigilo.">
        {(props) => <Textarea {...props} rows={5} value={form.other} onChange={(event) => change({ other: event.target.value })} />}
      </ChoiceField>
      {current && <p className="text-sm text-muted">Ao salvar, a versão anterior continua guardada.</p>}
    </FormShell>
  )
}
