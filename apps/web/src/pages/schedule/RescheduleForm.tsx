import { useState, type FormEvent } from 'react'
import { APPOINTMENT_MESSAGES, appointmentChangeSchema, AUTH_MESSAGES, saoPauloParts, validate } from '@favo/shared'
import type { Appointment, AppointmentChangeData, AppointmentConflict, ChangeScope } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { useChangeAppointment } from '@/hooks/mutations/useAppointmentMutations'
import { ClashWarning, type Fields, readFailure, SessionFields, sessionInput, type SessionForm } from './form-parts'

interface RescheduleFormProps {
  appointment: Appointment
  onSaved: (changed: number) => void
  /** Cancelled in another tab or device since it was opened: there is nothing left to edit (AC-7). */
  onCancelledMeanwhile: (message: string) => void
  onClose: () => void
}

/** Changes an appointment; for one of a series, asks whether the following ones change too (SPEC-006). */
export function RescheduleForm({ appointment, onSaved, onCancelledMeanwhile, onClose }: Readonly<RescheduleFormProps>) {
  const change = useChangeAppointment(appointment.id)
  const [form, setForm] = useState<SessionForm>(() => ({
    ...saoPauloParts(appointment.start),
    duration: String(appointment.durationMinutes),
    type: appointment.type,
    notes: appointment.notes ?? '',
  }))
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

  const save = async (data: AppointmentChangeData) => {
    closeQuestions()
    try {
      const { changed } = await change.mutateAsync(data)
      onSaved(changed)
    } catch (error) {
      const failure = readFailure(error)
      if ('conflicts' in failure) setClash({ data, conflicts: failure.conflicts })
      else if (failure.message === APPOINTMENT_MESSAGES.alreadyCancelled) onCancelledMeanwhile(failure.message)
      else refuse(failure.fields, failure.message)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    closeQuestions()
    const result = validate(appointmentChangeSchema, { ...sessionInput(form), scope: 'this' })
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    if (appointment.seriesId) setUnscoped(result.data)
    else void save(result.data)
  }

  const saveWith = (scope: ChangeScope) => {
    if (unscoped) void save({ ...unscoped, scope })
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

      {unscoped && (
        <div role="alertdialog" aria-labelledby="scope-title" className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p id="scope-title" className="text-sm font-medium text-slate-900">
            Este atendimento faz parte de uma série. O que você quer alterar?
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => saveWith('this')}>
              Somente este
            </Button>
            <Button type="button" onClick={() => saveWith('following')}>
              Este e os seguintes
            </Button>
          </div>
        </div>
      )}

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

      {formError && <FormAlert>{formError}</FormAlert>}
      <div className="flex gap-3">
        <Button type="submit" disabled={change.isPending}>
          {change.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
        <Button type="button" variant="outline" onClick={onClose} disabled={change.isPending}>
          Voltar sem salvar
        </Button>
      </div>
    </form>
  )
}
