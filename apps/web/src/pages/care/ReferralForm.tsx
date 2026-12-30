import { CARE_MESSAGES, REFERRAL_AREA_LABELS, REFERRAL_AREAS, referralSchema, todayInSaoPaulo, validate } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { useRefer } from '@/hooks/mutations/useCareMutations'
import { ChoiceField } from '@/pages/schedule/form-parts'
import type { CareFormProps } from './CareFormPage'
import { CheckField } from './CheckField'
import { FormShell, optionsOf, useSaveForm } from './form-shell'

/** To another professional, going on with the care or not (SPEC-025, AC-16). */
export function ReferralForm({ patientId, onSaved, onClose }: Readonly<CareFormProps>) {
  const { form, change, fields, formError, submit, pending } = useSaveForm({
    // The id is the same in every try, so a save whose answer was lost is not stored twice
    initial: () => ({ id: crypto.randomUUID() as string, area: '', date: todayInSaoPaulo(), professional: '', reason: '', continues: true }),
    check: (typed) => validate(referralSchema, typed),
    mutation: useRefer(patientId),
    onSaved: () => onSaved(CARE_MESSAGES.referralSaved),
  })
  return (
    <FormShell submitLabel="Salvar encaminhamento" pending={pending} formError={formError} onSubmit={submit} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField label="Para" error={fields.area}>
          {(props) => (
            <Select {...props} value={form.area} placeholder="Escolha a área" options={optionsOf(REFERRAL_AREAS, REFERRAL_AREA_LABELS)} onChange={(area) => change({ area })} />
          )}
        </ChoiceField>
        <ChoiceField label="Data" error={fields.date}>
          {(props) => <DatePicker {...props} label="Data" value={form.date} max={todayInSaoPaulo()} onChange={(date) => change({ date })} />}
        </ChoiceField>
      </div>
      <TextField
        label="Profissional ou serviço"
        value={form.professional}
        onChange={(event) => change({ professional: event.target.value })}
        error={fields.professional}
        hint="Opcional."
      />
      <ChoiceField label="Motivo" error={fields.reason}>
        {(props) => <Textarea {...props} rows={5} value={form.reason} onChange={(event) => change({ reason: event.target.value })} />}
      </ChoiceField>
      <CheckField label="O acompanhamento comigo continua" checked={form.continues} onChange={(continues) => change({ continues })} />
    </FormShell>
  )
}
