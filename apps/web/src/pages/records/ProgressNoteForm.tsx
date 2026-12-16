import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AUTH_MESSAGES, PROGRESS_NOTE_MESSAGES, progressNoteSchema, saoPauloParts, validate } from '@favo/shared'
import type { LinkableAppointment } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button, Textarea } from '@/components/ui/index'
import { useWriteProgressNote } from '@/hooks/mutations/useWriteProgressNote'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { ChoiceField, type Fields, readFailure, SELECT } from '@/pages/schedule/form-parts'
import { dateAndTime, typeLabel } from '@/pages/schedule/format'

const LEAVE = { description: PROGRESS_NOTE_MESSAGES.leave, stay: 'Continuar escrevendo' }

interface ProgressNoteFormProps {
  patientId: string
  /** The most recent ones that can be linked. */
  appointments: LinkableAppointment[]
  /** The one she came from, maybe older than those. */
  chosen?: LinkableAppointment
  /** Why the one she came from is not chosen. */
  refusal: string
}

export function ProgressNoteForm({ patientId, appointments, chosen, refusal }: Readonly<ProgressNoteFormProps>) {
  const navigate = useNavigate()
  const write = useWriteProgressNote(patientId)
  const [form, setForm] = useState(() => ({
    // The same in every try, so a save whose answer was lost is not written twice (AC-11)
    id: crypto.randomUUID() as string,
    ...saoPauloParts(chosen?.start ?? new Date()),
    text: '',
    appointmentId: chosen?.id ?? '',
  }))
  const [fields, setFields] = useState<Fields>(refusal ? { appointmentId: refusal } : {})
  const [formError, setFormError] = useState('')
  useUnsavedChanges(form.text.trim() !== '', LEAVE)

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
    const result = validate(progressNoteSchema, form)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    // These callbacks do not run once the page is closed: a late answer does not pull her back
    write.mutate(result.data, {
      onSuccess: () => navigate(`/patients/${patientId}/notes`, { replace: true, state: { notice: PROGRESS_NOTE_MESSAGES.saved } }),
      onError: (error) => {
        const failure = readFailure(error)
        if ('message' in failure) refuse(failure.fields, failure.message)
      },
    })
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Escrever evolução" className="space-y-5">
      <fieldset disabled={write.isPending} className="min-w-0 space-y-4">
        <ChoiceField label="Atendimento" error={fields.appointmentId}>
          {(props) => (
            <select {...props} value={form.appointmentId} onChange={(event) => chooseAppointment(event.target.value)} className={SELECT}>
              <option value="">Sem atendimento</option>
              {options.map((appointment) => (
                <option key={appointment.id} value={appointment.id}>
                  {dateAndTime(appointment.start)} · {typeLabel(appointment)}
                </option>
              ))}
            </select>
          )}
        </ChoiceField>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Data" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} error={fields.date} />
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
          {(props) => <Textarea {...props} rows={12} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} />}
        </ChoiceField>
      </fieldset>

      {formError && <FormAlert>{formError}</FormAlert>}
      <Button type="submit" disabled={write.isPending}>
        {write.isPending ? 'Salvando...' : 'Salvar evolução'}
      </Button>
    </form>
  )
}
