import { useId, type ReactNode } from 'react'
import { APPOINTMENT_MESSAGES, APPOINTMENT_TYPE_LABELS, APPOINTMENT_TYPES, AUTH_MESSAGES, formatDateBr, saoPauloParts } from '@favo/shared'
import type { AppointmentConflict, AppointmentType, ChangeScope } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { Button, Label, selectStyles, Textarea } from '@/components/ui/index'
import { ApiRequestError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { dateAndTimeRange } from './format'

/** Message of each field, by its name in the API. */
export type Fields = Record<string, string>

export const SELECT = cn(selectStyles, 'w-full')

interface ChoiceProps {
  id: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/** A labeled select or textarea whose error is announced as its description, like TextField. */
export function ChoiceField({ label, error, children }: Readonly<{ label: string; error?: string; children: (props: ChoiceProps) => ReactNode }>) {
  const id = useId()
  const descriptionId = `${id}-description`
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? descriptionId : undefined })}
      {error && (
        <p id={descriptionId} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** What a new appointment and a change of one have in common, as typed. */
export interface SessionForm {
  date: string
  time: string
  duration: string
  type: AppointmentType
  notes: string
}

export function sessionInput(form: SessionForm) {
  return {
    date: form.date,
    time: form.time,
    durationMinutes: form.duration.trim() === '' ? Number.NaN : Number(form.duration),
    type: form.type,
    notes: form.notes,
  }
}

interface SessionFieldsProps {
  form: SessionForm
  fields: Fields
  onChange: (changes: Partial<SessionForm>) => void
  /** Comes before the other fields, such as the patient of a new appointment. */
  children?: ReactNode
  /** Comes after them, such as the fee. */
  last?: ReactNode
}

export function SessionFields({ form, fields, onChange, children, last }: Readonly<SessionFieldsProps>) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {children}
        <ChoiceField label="Tipo" error={fields.type}>
          {(props) => (
            <select {...props} value={form.type} onChange={(event) => onChange({ type: event.target.value as AppointmentType })} className={SELECT}>
              {APPOINTMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {APPOINTMENT_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          )}
        </ChoiceField>
        <TextField label="Data" type="date" value={form.date} onChange={(event) => onChange({ date: event.target.value })} error={fields.date} />
        <TextField
          label="Horário"
          type="time"
          value={form.time}
          onChange={(event) => onChange({ time: event.target.value })}
          error={fields.time}
          hint="Horário de Brasília."
        />
        <TextField
          label="Duração (minutos)"
          type="number"
          min={10}
          max={480}
          value={form.duration}
          onChange={(event) => onChange({ duration: event.target.value })}
          error={fields.durationMinutes}
        />
        {last}
      </div>

      <ChoiceField label="Observações" error={fields.notes}>
        {(props) => (
          <Textarea {...props} value={form.notes} onChange={(event) => onChange({ notes: event.target.value })} rows={3} />
        )}
      </ChoiceField>
    </>
  )
}

function conflictText(conflict: AppointmentConflict, series: boolean) {
  const other = `${dateAndTimeRange(conflict.appointment)} · ${conflict.appointment.patientName}.`
  if (!series) return `Este horário coincide com: ${other}`
  const session = saoPauloParts(conflict.start)
  return `A sessão de ${formatDateBr(session.date)} ${session.time} coincide com: ${other}`
}

interface ClashWarningProps {
  conflicts: AppointmentConflict[]
  /** More than one session was sent: each line says which one clashes. */
  series: boolean
  confirmLabel: string
  pending: boolean
  onConfirm: () => void
  onClose: () => void
}

/** The clash warning of SPEC-005 (AC-7 to AC-10), also of a change (SPEC-006, AC-4). */
export function ClashWarning({ conflicts, series, confirmLabel, pending, onConfirm, onClose }: Readonly<ClashWarningProps>) {
  return (
    <div role="alertdialog" aria-labelledby="clash-title" className="space-y-3 rounded-lg border border-accent bg-warning-soft p-4">
      <p id="clash-title" className="text-sm font-medium text-warning">
        {APPOINTMENT_MESSAGES.overlap}
      </p>
      <ul className="space-y-1 text-sm text-warning">
        {conflicts.map((conflict) => (
          <li key={`${conflict.start}-${conflict.appointment.id}`}>{conflictText(conflict, series)}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onConfirm} disabled={pending}>
          {confirmLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Escolher outro horário
        </Button>
      </div>
    </div>
  )
}

/** Asks whether a change of one of a series is also for the following ones (SPEC-006, SPEC-007). */
export function ScopeQuestion({ onChoose }: Readonly<{ onChoose: (scope: ChangeScope) => void }>) {
  return (
    <div role="alertdialog" aria-labelledby="scope-title" className="space-y-3 rounded-xl border border-line bg-canvas p-4">
      <p id="scope-title" className="text-sm font-medium text-ink">
        Este atendimento faz parte de uma série. O que você quer alterar?
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => onChoose('this')}>
          Somente este
        </Button>
        <Button type="button" onClick={() => onChoose('following')}>
          Este e os seguintes
        </Button>
      </div>
    </div>
  )
}

/** The API refused the action because of the state the appointment is in now. */
export function isConflict(error: unknown) {
  return error instanceof ApiRequestError && error.status === 409
}

/** What a refused save shows: the clashes to decide on, or the message of each field and of the form. */
export function readFailure(error: unknown): { conflicts: AppointmentConflict[] } | { fields: Fields; message: string } {
  if (!(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500) {
    return { fields: {}, message: AUTH_MESSAGES.unexpected }
  }
  if (error.status === 409 && Array.isArray(error.body.conflicts)) {
    return { conflicts: error.body.conflicts as AppointmentConflict[] }
  }
  const hasFields = Object.keys(error.fields).length > 0
  return { fields: error.fields, message: hasFields ? AUTH_MESSAGES.invalidData : error.message }
}
