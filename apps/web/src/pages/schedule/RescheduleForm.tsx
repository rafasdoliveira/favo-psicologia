import { useId, useState, type FormEvent } from 'react'
import { APPOINTMENT_MESSAGES, appointmentChangeSchema, AUTH_MESSAGES, saoPauloParts, validate } from '@favo/shared'
import type { Appointment, AppointmentChangeData, AppointmentConflict } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { Button } from '@/components/ui/index'
import { useChangeAppointment } from '@/hooks/mutations/useAppointmentMutations'
import { ClashWarning, type Fields, readFailure, Item, ScopeQuestion, SessionFields, SessionItems, sessionInput, type SessionForm } from './form-parts'
import { OutsideHours } from './OutsideHours'

interface RescheduleFormProps {
  appointment: Appointment
  /** Loads the appointment as it is now; undefined when it fails. */
  loadCurrent: () => Promise<Appointment | undefined>
  onSaved: (changed: number) => void
  /** Cancelled in another tab or device since it was opened: there is nothing left to edit (AC-7). */
  onCancelledMeanwhile: (message: string) => void
  onClose: () => void
}

function formOf(appointment: Appointment): SessionForm {
  return {
    ...saoPauloParts(appointment.start),
    duration: String(appointment.durationMinutes),
    type: appointment.type,
    notes: appointment.notes ?? '',
  }
}

/** What was typed stays; a field still as it was in `opened` takes the value of `current`. */
function keepTyped(form: SessionForm, opened: SessionForm, current: SessionForm): SessionForm {
  const typed = Object.entries(form).filter(([field, value]) => value !== opened[field as keyof SessionForm])
  return { ...current, ...Object.fromEntries(typed) }
}

/** Changes an appointment; for one of a series, asks whether the following ones change too (SPEC-006). */
export function RescheduleForm({ appointment, loadCurrent, onSaved, onCancelledMeanwhile, onClose }: Readonly<RescheduleFormProps>) {
  const change = useChangeAppointment(appointment.id)
  const [form, setForm] = useState<SessionForm>(() => formOf(appointment))
  // What the form was filled in from: the appointment may load again behind it without her seeing it (#44)
  const [opened, setOpened] = useState(appointment)
  // The current data, asked for when the change is refused for being out of date
  const [current, setCurrent] = useState<'loading' | 'failed' | 'shown' | null>(null)
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  // Valid data waiting for "Somente este" or "Este e os seguintes"
  const [unscoped, setUnscoped] = useState<AppointmentChangeData | null>(null)
  // What was sent when the clash warning came: "Salvar mesmo assim" sends exactly that (AC-4)
  const [clash, setClash] = useState<{ data: AppointmentChangeData; conflicts: AppointmentConflict[] } | null>(null)

  const closeQuestions = () => {
    setUnscoped(null)
    setClash(null)
  }

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
  }

  const showCurrent = async () => {
    setCurrent('loading')
    const newer = await loadCurrent()
    if (!newer) return setCurrent('failed')
    if (newer.status === 'cancelled') return onCancelledMeanwhile(APPOINTMENT_MESSAGES.alreadyCancelled)
    setForm((typed) => keepTyped(typed, formOf(opened), formOf(newer)))
    setOpened(newer)
    setCurrent('shown')
  }

  const save = async (data: AppointmentChangeData) => {
    closeQuestions()
    try {
      const { changed } = await change.mutateAsync(data)
      onSaved(changed)
    } catch (error) {
      const failure = readFailure(error)
      if ('conflicts' in failure) setClash({ data, conflicts: failure.conflicts })
      else if (failure.message === APPOINTMENT_MESSAGES.alreadyCancelled) onCancelledMeanwhile(failure.message)
      else {
        // The revision has no field of its own in the form to show its message
        refuse(failure.fields, failure.fields.revision ?? failure.message)
        if (failure.message === APPOINTMENT_MESSAGES.outdated) await showCurrent()
      }
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    closeQuestions()
    const result = validate(appointmentChangeSchema, {
      ...sessionInput(form),
      scope: 'this',
      revision: opened.revision,
    })
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    if (appointment.seriesId) setUnscoped(result.data)
    else void save(result.data)
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Remarcar atendimento" className="space-y-6">
      <fieldset disabled={change.isPending} className="min-w-0 space-y-6">
        <SessionFields
          form={form}
          fields={fields}
          onChange={(changes) => {
            setForm({ ...form, ...changes })
            // A change makes the questions stale: closing them keeps a new time from going out unchecked
            closeQuestions()
          }}
        />
      </fieldset>

      <OutsideHours form={form} />

      {formError && <FormAlert>{formError}</FormAlert>}
      <div aria-live="polite" className="empty:hidden">
        {current === 'loading' && <p className="text-sm text-muted">Carregando os dados atuais...</p>}
        {current === 'shown' && <CurrentData appointment={opened} />}
      </div>
      {current === 'failed' && <LoadFailure onRetry={() => void showCurrent()} />}

      {unscoped && <ScopeQuestion onChoose={(scope) => void save({ ...unscoped, scope })} />}

      {clash && (
        <ClashWarning
          conflicts={clash.conflicts}
          series={clash.data.scope === 'following'}
          confirmLabel="Salvar mesmo assim"
          pending={change.isPending}
          onConfirm={() => void save({ ...clash.data, allowOverlap: true })}
          onClose={closeQuestions}
        />
      )}

      <div className="flex gap-3">
        <Button type="submit" disabled={change.isPending || current === 'loading'}>
          {change.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
        <Button type="button" variant="outline" onClick={onClose} disabled={change.isPending}>
          Voltar sem salvar
        </Button>
      </div>
    </form>
  )
}

/** The appointment as it is now, to decide with it on the screen before saving again (#44). */
function CurrentData({ appointment }: Readonly<{ appointment: Appointment }>) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <h2 id={titleId} className="text-sm font-semibold text-ink">
        Dados atuais do atendimento
      </h2>
      <p className="text-sm text-body">
        Os campos que você não alterou já mostram estes dados. Ao salvar, o que você digitou substitui o que está aqui.
      </p>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <SessionItems appointment={appointment} />
        <Item label="Observações" value={appointment.notes ?? '—'} />
      </dl>
    </section>
  )
}
