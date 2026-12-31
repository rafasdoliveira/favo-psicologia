import { useId, type ReactNode } from 'react'
import { APPOINTMENT_TYPE_LABELS, APPOINTMENT_TYPES, AUTH_MESSAGES, formatDateBr, saoPauloParts } from '@favo/shared'
import type { Appointment, AppointmentConflict, AppointmentType, ChangeScope } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  buttonStyles,
  Label,
  Textarea,
} from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { ApiRequestError } from '@/lib/api'
import { dateAndTimeRange, timeRange, typeLabel } from './format'

/** Message of each field, by its name in the API. */
export type Fields = Record<string, string>

export const IN_A_SERIES = 'Este atendimento faz parte de uma série.'

/** Two short fields side by side in a drawer. */
const PAIR = 'grid grid-cols-2 items-start gap-3'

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
  /** Beside the duration, such as the fee. */
  children?: ReactNode
}

export function SessionFields({ form, fields, onChange, children }: Readonly<SessionFieldsProps>) {
  return (
    <>
      <ChoiceField label="Tipo" error={fields.type}>
        {(props) => <Select {...props} value={form.type} options={TYPE_OPTIONS} onChange={(type) => onChange({ type })} />}
      </ChoiceField>
      <div className={PAIR}>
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
      </div>
      <div className={children ? PAIR : undefined}>
        <TextField
          label="Duração (minutos)"
          type="number"
          min={10}
          max={480}
          value={form.duration}
          onChange={(event) => onChange({ duration: event.target.value })}
          error={fields.durationMinutes}
        />
        {children}
      </div>
    </>
  )
}

export function NotesField({ form, fields, onChange }: Readonly<Pick<SessionFieldsProps, 'form' | 'fields' | 'onChange'>>) {
  return (
    <ChoiceField label="Observações" error={fields.notes}>
      {(props) => <Textarea {...props} value={form.notes} onChange={(event) => onChange({ notes: event.target.value })} rows={3} />}
    </ChoiceField>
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

interface SaveQuestionProps {
  title: string
  description?: string
  /** Below the description, such as the list of what it warns of. */
  children?: ReactNode
  actions: { label: string; onChoose: () => void }[]
  /** Closes it without sending anything. */
  back: string
  onClose: () => void
  /** Where she goes on after closing it; the button that saves when left out. */
  returnsTo?: 'time'
}

/** Asked over the drawer before saving, which stays as it was filled in (SPEC-023, AC-14 and AC-16). */
export function SaveQuestion({ title, description, children, actions, back, onClose, returnsTo }: Readonly<SaveQuestionProps>) {
  const id = useId()
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent
        // Each part of what it says, and not only the first
        aria-describedby={description || children ? id : undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          document.querySelector<HTMLElement>(returnsTo ? '[role="dialog"] input[type="time"]' : '[role="dialog"] [type="submit"]')?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
        </AlertDialogHeader>
        <div id={id} className="max-h-[50dvh] space-y-2 overflow-y-auto text-base text-body empty:hidden">
          {description && <p>{description}</p>}
          {children}
        </div>
        <AlertDialogFooter className="flex-col sm:flex-row">
          {actions.map(({ label, onChoose }) => (
            <AlertDialogAction key={label} className={buttonStyles()} onClick={onChoose}>
              {label}
            </AlertDialogAction>
          ))}
          <AlertDialogCancel className={buttonStyles({ variant: 'outline' })}>{back}</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

interface ClashQuestionProps {
  conflicts: AppointmentConflict[]
  /** More than one session was sent: each line says which one clashes. */
  series: boolean
  confirmLabel: string
  onConfirm: () => void
  onClose: () => void
}

/** The clash warning of SPEC-005 (AC-7 to AC-10), also of a change (SPEC-006, AC-4). */
export function ClashQuestion({ conflicts, series, confirmLabel, onConfirm, onClose }: Readonly<ClashQuestionProps>) {
  return (
    <SaveQuestion title="Horário ocupado" actions={[{ label: confirmLabel, onChoose: onConfirm }]} back="Escolher outro horário" onClose={onClose} returnsTo="time">
      <ul className="space-y-1 [overflow-wrap:anywhere]">
        {conflicts.map((conflict) => (
          <li key={`${conflict.start}-${conflict.appointment.id}`}>{conflictText(conflict, series)}</li>
        ))}
      </ul>
    </SaveQuestion>
  )
}

interface BlockedQuestionProps {
  message: string
  onConfirm: () => void
  onClose: () => void
}

/** The sessions of a series on blocked days, which may be left out (SPEC-030, AC-15). */
export function BlockedQuestion({ message, onConfirm, onClose }: Readonly<BlockedQuestionProps>) {
  return (
    <SaveQuestion
      title="Agenda bloqueada"
      description={message}
      actions={[{ label: 'Agendar sem estas datas', onChoose: onConfirm }]}
      back="Escolher outro horário"
      onClose={onClose}
      returnsTo="time"
    />
  )
}

/** Whether a change of one of a series is also for the following ones (SPEC-006). */
export function ScopeQuestion({ onChoose, onClose }: Readonly<{ onChoose: (scope: ChangeScope) => void; onClose: () => void }>) {
  return (
    <SaveQuestion
      title="Remarcar atendimento"
      description={IN_A_SERIES}
      actions={[
        { label: 'Somente este', onChoose: () => onChoose('this') },
        { label: 'Este e os seguintes', onChoose: () => onChoose('following') },
      ]}
      back="Voltar"
      onClose={onClose}
    />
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
