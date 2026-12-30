import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react'
import { APPOINTMENT_MESSAGES, APPOINTMENT_TYPE_LABELS, APPOINTMENT_TYPES, AUTH_MESSAGES, formatDateBr, saoPauloParts } from '@favo/shared'
import type { Appointment, AppointmentConflict, AppointmentType, ChangeScope } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { Button, Label, Textarea } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { ApiRequestError } from '@/lib/api'
import { dateAndTimeRange, timeRange, typeLabel } from './format'

/** Message of each field, by its name in the API. */
export type Fields = Record<string, string>

const TYPE_OPTIONS = APPOINTMENT_TYPES.map((value) => ({ value, label: APPOINTMENT_TYPE_LABELS[value] }))

interface ChoiceProps {
  id: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

interface ChoiceFieldProps {
  label: string
  error?: string
  hint?: string
  children: (props: ChoiceProps) => ReactNode
}

/** A labeled `Select`, `Combobox` or textarea whose error or hint is announced as its description, like TextField. */
export function ChoiceField({ label, error, hint, children }: Readonly<ChoiceFieldProps>) {
  const id = useId()
  const descriptionId = `${id}-description`
  const description = error ?? hint
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': description ? descriptionId : undefined })}
      {description && (
        <p id={descriptionId} className={error ? 'text-xs text-danger' : 'text-xs text-muted'}>
          {description}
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
          {(props) => <Select {...props} value={form.type} options={TYPE_OPTIONS} onChange={(type) => onChange({ type })} />}
        </ChoiceField>
        <ChoiceField label="Data" error={fields.date}>
          {(props) => <DatePicker {...props} label="Data" value={form.date} onChange={(date) => onChange({ date })} />}
        </ChoiceField>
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

/** One line of a `dl`. */
export function Item({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="whitespace-pre-line break-words text-ink">{value}</dd>
    </div>
  )
}

/** When the session is, its type and its duration, in a `dl`. */
export function SessionItems({ appointment }: Readonly<{ appointment: Appointment }>) {
  return (
    <>
      <Item label="Data e horário" value={`${formatDateBr(saoPauloParts(appointment.start).date)}, ${timeRange(appointment)}`} />
      <Item label="Tipo" value={typeLabel(appointment)} />
      <Item label="Duração" value={`${appointment.durationMinutes} minutos`} />
    </>
  )
}

function conflictText(conflict: AppointmentConflict, series: boolean) {
  const other = `${dateAndTimeRange(conflict.appointment)} · ${conflict.appointment.patientName}.`
  if (!series) return `Este horário coincide com: ${other}`
  const session = saoPauloParts(conflict.start)
  return `A sessão de ${formatDateBr(session.date)} ${session.time} coincide com: ${other}`
}

interface WarningProps {
  title: string
  /** What it warns of, below the title. */
  children?: ReactNode
  confirmLabel: string
  pending: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Why it was not saved, with a way to save anyway; takes the focus, so that who does not see it hears it. */
function Warning({ title, children, confirmLabel, pending, onConfirm, onClose }: Readonly<WarningProps>) {
  const id = useId()
  const warning = useRef<HTMLDivElement>(null)
  useEffect(() => warning.current?.focus(), [])
  const chooseAnother = (event: MouseEvent<HTMLElement>) => {
    // The button leaves with the warning: the focus goes to what she is about to change
    event.currentTarget.closest('form')?.querySelector<HTMLElement>('input[type="time"]')?.focus()
    onClose()
  }
  return (
    <div
      ref={warning}
      role="alertdialog"
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      aria-describedby={children ? `${id}-details` : undefined}
      className="space-y-3 rounded-lg border border-warning/40 bg-warning-soft p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <p id={`${id}-title`} className="text-sm font-medium text-warning">
        {title}
      </p>
      {children && <div id={`${id}-details`}>{children}</div>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onConfirm} disabled={pending}>
          {confirmLabel}
        </Button>
        <Button type="button" variant="outline" onClick={chooseAnother}>
          Escolher outro horário
        </Button>
      </div>
    </div>
  )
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
export function ClashWarning({ conflicts, series, ...warning }: Readonly<ClashWarningProps>) {
  return (
    <Warning title={APPOINTMENT_MESSAGES.overlap} {...warning}>
      <ul className="space-y-1 text-sm text-warning">
        {conflicts.map((conflict) => (
          <li key={`${conflict.start}-${conflict.appointment.id}`}>{conflictText(conflict, series)}</li>
        ))}
      </ul>
    </Warning>
  )
}

interface BlockedWarningProps {
  message: string
  pending: boolean
  onConfirm: () => void
  onClose: () => void
}

/** The sessions of a series on blocked days, which may be left out (SPEC-030, AC-15). */
export function BlockedWarning({ message, ...warning }: Readonly<BlockedWarningProps>) {
  return <Warning title={message} confirmLabel="Agendar sem estas datas" {...warning} />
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
export function readFailure(error: unknown): { conflicts: AppointmentConflict[] } | { fields: Fields; message: string; blocked?: string[] } {
  if (!(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500) {
    return { fields: {}, message: AUTH_MESSAGES.unexpected }
  }
  if (error.status === 409 && Array.isArray(error.body.conflicts)) {
    return { conflicts: error.body.conflicts as AppointmentConflict[] }
  }
  if (error.status === 409 && Array.isArray(error.body.blocked)) {
    return { fields: {}, message: error.message, blocked: error.body.blocked as string[] }
  }
  const hasFields = Object.keys(error.fields).length > 0
  return { fields: error.fields, message: hasFields ? AUTH_MESSAGES.invalidData : error.message }
}
