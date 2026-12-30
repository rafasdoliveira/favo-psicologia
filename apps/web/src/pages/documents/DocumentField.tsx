import { todayInSaoPaulo, VALIDITIES } from '@favo/shared'
import type { DocumentField as Field } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { CheckField } from '@/components/ui/check-field'
import { ChoiceField } from '@/pages/schedule/form-parts'

const VALIDITY_OPTIONS = VALIDITIES.map((value) => ({ value, label: value }))

interface DocumentFieldProps {
  field: Field
  value: string
  error?: string
  onChange: (value: string) => void
}

/** One field of a document, by its kind. */
export function DocumentField({ field: { kind, label, hint }, value, error, onChange }: Readonly<DocumentFieldProps>) {
  if (kind === 'line') return <TextField label={label} hint={hint} value={value} error={error} onChange={(event) => onChange(event.target.value)} />
  if (kind === 'check') return <CheckField label={label} checked={value !== ''} error={error} onChange={(checked) => onChange(checked ? 'yes' : '')} />
  return (
    <ChoiceField label={label} hint={hint} error={error}>
      {(props) => {
        if (kind === 'text') return <Textarea {...props} rows={8} value={value} onChange={(event) => onChange(event.target.value)} />
        if (kind === 'date') return <DatePicker {...props} label={label} value={value} max={todayInSaoPaulo()} onChange={onChange} />
        return <Select {...props} value={value} placeholder="Escolha a validade" options={VALIDITY_OPTIONS} onChange={onChange} />
      }}
    </ChoiceField>
  )
}
