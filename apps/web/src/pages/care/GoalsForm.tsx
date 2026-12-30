import { CARE_MESSAGES, currentVersion, formatDateBr, goalsSchema, saoPauloParts, validate } from '@favo/shared'
import { DatePicker } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/index'
import { useSaveGoals } from '@/hooks/mutations/useCareMutations'
import { ChoiceField } from '@/pages/schedule/form-parts'
import type { CareFormProps } from './CareFormPage'
import { FormShell, useSaveForm } from './form-shell'

/** The demand and the goals: the first version, or the next one over the current (SPEC-025, AC-3, AC-6). */
export function GoalsForm({ patientId, care, onSaved, onClose }: Readonly<CareFormProps>) {
  const current = currentVersion(care.goals)
  const { form, change, fields, formError, submit, pending } = useSaveForm({
    initial: () => ({ version: current?.version ?? 0, demand: current?.demand ?? '', goals: current?.goals ?? '', reviewOn: current?.reviewOn ?? '' }),
    check: (typed) => validate(goalsSchema, typed),
    mutation: useSaveGoals(patientId),
    onSaved: () => onSaved(CARE_MESSAGES.goalsSaved),
  })
  const kept = current
    ? `A versão de ${formatDateBr(saoPauloParts(current.savedAt).date)} continua guardada.`
    : 'Ao rever os objetivos, a versão anterior continua guardada.'
  return (
    <FormShell submitLabel={current ? 'Salvar nova versão' : 'Salvar objetivos'} pending={pending} formError={formError} onSubmit={submit} onClose={onClose}>
      <ChoiceField label="Demanda" error={fields.demand}>
        {(props) => <Textarea {...props} rows={5} value={form.demand} onChange={(event) => change({ demand: event.target.value })} />}
      </ChoiceField>
      <ChoiceField label="Objetivos do trabalho" error={fields.goals} hint={kept}>
        {(props) => <Textarea {...props} rows={5} value={form.goals} onChange={(event) => change({ goals: event.target.value })} />}
      </ChoiceField>
      <div className="sm:max-w-xs">
        <ChoiceField label="Rever em" error={fields.reviewOn} hint="Opcional. Aparece no Início quando chegar a data.">
          {(props) => <DatePicker {...props} label="Rever em" value={form.reviewOn} onChange={(reviewOn) => change({ reviewOn })} />}
        </ChoiceField>
      </div>
    </FormShell>
  )
}
