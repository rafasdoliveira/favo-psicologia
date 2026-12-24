import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AUTH_MESSAGES, PROGRESS_NOTE_MESSAGES, saoPauloParts, todayInSaoPaulo } from '@favo/shared'
import type { LinkableAppointment, ProgressNote, ValidationResult } from '@favo/shared'
import type { UseMutationResult } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { Button, Textarea } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { notifySuccess } from '@/components/ui/sonner'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { ChoiceField, type Fields, readFailure } from '@/pages/schedule/form-parts'
import { dateAndTime, typeLabel } from '@/pages/schedule/format'

const LEAVE = { description: PROGRESS_NOTE_MESSAGES.leave, stay: 'Continuar escrevendo' }

/** A note as it is typed. */
export interface NoteForm {
  date: string
  time: string
  text: string
  appointmentId: string
}

interface ProgressNoteFormProps<Data> {
  /** Where the list of the notes is, opened after saving. */
  notes: string
  initial: NoteForm
  /** The most recent ones that can be linked. */
  appointments: LinkableAppointment[]
  /** The one of the note, maybe older than those. */
  chosen?: LinkableAppointment
  /** Why the appointment she came from is not chosen. */
  refusal?: string
  isUnsaved: (form: NoteForm) => boolean
  check: (form: NoteForm) => ValidationResult<Data>
  mutation: UseMutationResult<ProgressNote, Error, Data>
  submitLabel: string
  /** What the list of the notes shows after saving. */
  savedMessage: string
  cancellable?: boolean
}

export function ProgressNoteForm<Data>(props: Readonly<ProgressNoteFormProps<Data>>) {
  const { notes, initial, appointments, chosen, refusal, isUnsaved, check, mutation, submitLabel, savedMessage, cancellable } = props
  const navigate = useNavigate()
  const [form, setForm] = useState(initial)
  const [fields, setFields] = useState<Fields>(refusal ? { appointmentId: refusal } : {})
  const [formError, setFormError] = useState('')
  useUnsavedChanges(isUnsaved(form), LEAVE)

  const options = chosen && !appointments.some(({ id }) => id === chosen.id) ? [chosen, ...appointments] : appointments

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
  }

  const chooseAppointment = (appointmentId: string) => {
    const appointment = options.find(({ id }) => id === appointmentId)
    setForm({ ...form, appointmentId, ...(appointment ? saoPauloParts(appointment.start) : {}) })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const result = check(form)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    // These callbacks do not run once the page is closed: a late answer does not pull her back
    mutation.mutate(result.data, {
      onSuccess: () => {
        notifySuccess(savedMessage)
        navigate(notes, { replace: true })
      },
      onError: (error) => {
        const failure = readFailure(error)
        if ('message' in failure) refuse(failure.fields, failure.message)
      },
    })
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label={submitLabel} className="space-y-5">
      <fieldset disabled={mutation.isPending} className="min-w-0 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ChoiceField label="Atendimento" error={fields.appointmentId}>
            {(choice) => (
              <Select
                {...choice}
                value={form.appointmentId}
                options={[
                  { value: '', label: 'Sem atendimento' },
                  ...options.map((appointment) => ({ value: appointment.id, label: `${dateAndTime(appointment.start)} · ${typeLabel(appointment)}` })),
                ]}
                onChange={chooseAppointment}
              />
            )}
          </ChoiceField>
          <ChoiceField label="Data" error={fields.date}>
            {(props) => <DatePicker {...props} label="Data" value={form.date} max={todayInSaoPaulo()} onChange={(date) => setForm({ ...form, date })} />}
          </ChoiceField>
          <TextField
            label="Horário"
            type="time"
            value={form.time}
            onChange={(event) => setForm({ ...form, time: event.target.value })}
            error={fields.time}
            hint="Horário de Brasília."
          />
        </div>
        <ChoiceField label="Evolução" error={fields.text}>
          {(choice) => <Textarea {...choice} rows={12} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} />}
        </ChoiceField>
      </fieldset>

      {formError && <FormAlert>{formError}</FormAlert>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Salvando...' : submitLabel}
        </Button>
        {cancellable &&
          (mutation.isPending ? (
            // The version being sent cannot be taken back
            <Button type="button" variant="ghost" disabled>
              Cancelar
            </Button>
          ) : (
            <Link to={notes} className="text-sm text-muted hover:underline">
              Cancelar
            </Link>
          ))}
      </div>
    </form>
  )
}
