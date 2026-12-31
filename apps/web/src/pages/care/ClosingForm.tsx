import { CARE_MESSAGES, CLOSING_REASON_LABELS, CLOSING_REASONS, closingSchema, formatAmount, todayInSaoPaulo, validate } from '@favo/shared'
import { DatePicker } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { useCloseCare } from '@/hooks/mutations/useCareMutations'
import { ChoiceField } from '@/pages/schedule/form-parts'
import type { CareFormProps } from './CareDrawer'
import { CheckField } from '@/components/ui/check-field'
import { FormShell, optionsOf, useSaveForm } from './form-shell'

/** Closes the care; the patient leaves the active ones and the record is kept (SPEC-025, AC-17, AC-18). */
export function ClosingForm({ patientId, care, onSaved }: Readonly<CareFormProps>) {
  const { form, change, fields, shell } = useSaveForm({
    initial: () => ({ reason: '', date: todayInSaoPaulo(), summary: '', cancelUpcoming: true }),
    check: (typed) => validate(closingSchema, typed),
    mutation: useCloseCare(patientId),
    onSaved: () => onSaved(CARE_MESSAGES.closingSaved),
  })
  return (
    <FormShell submitLabel="Encerrar acompanhamento" {...shell}>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField label="Motivo" error={fields.reason}>
          {(props) => (
            <Select {...props} value={form.reason} placeholder="Escolha o motivo" options={optionsOf(CLOSING_REASONS, CLOSING_REASON_LABELS)} onChange={(reason) => change({ reason })} />
          )}
        </ChoiceField>
        <ChoiceField label="Data" error={fields.date}>
          {(props) => <DatePicker {...props} label="Data" value={form.date} max={todayInSaoPaulo()} onChange={(date) => change({ date })} />}
        </ChoiceField>
      </div>
      <ChoiceField label="Síntese do encerramento" error={fields.summary} hint="Fica no prontuário.">
        {(props) => <Textarea {...props} rows={6} value={form.summary} onChange={(event) => change({ summary: event.target.value })} />}
      </ChoiceField>
      <CheckField label="Cancelar os atendimentos já agendados" checked={form.cancelUpcoming} onChange={(cancelUpcoming) => change({ cancelUpcoming })} />
      <p className="text-sm text-muted">O paciente sai da lista de ativos. Os atendimentos cancelados não voltam se você retomar o acompanhamento.</p>
      {care.due.appointments > 0 && (
        <div className="rounded-lg bg-warning-soft p-4 text-sm text-warning">
          <p className="font-semibold">{formatAmount(care.due.amount)} pendentes</p>
          <p>O encerramento não apaga a cobrança. Ela continua no Financeiro.</p>
        </div>
      )}
    </FormShell>
  )
}
