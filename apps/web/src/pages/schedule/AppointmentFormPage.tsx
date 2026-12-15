import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  APPOINTMENT_MESSAGES,
  APPOINTMENT_TYPE_LABELS,
  APPOINTMENT_TYPES,
  appointmentSchema,
  AUTH_MESSAGES,
  DEFAULT_DURATION_MINUTES,
  FREQUENCIES,
  FREQUENCY_LABELS,
  formatDateBr,
  isRealDate,
  MAX_SERIES_SESSIONS,
  saoPauloParts,
  seriesDates,
  todayInSaoPaulo,
  validate,
} from '@favo/shared'
import type { AppointmentConflict, AppointmentInput, AppointmentType, Frequency } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button, Label } from '@/components/ui/index'
import { useCreateAppointments } from '@/hooks/mutations/useAppointmentMutations'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { ApiRequestError } from '@/lib/api'
import { dateAndTimeRange } from './format'

interface Form {
  patientId: string
  date: string
  time: string
  duration: string
  type: AppointmentType
  notes: string
  repeat: boolean
  frequency: Frequency
  ends: 'count' | 'until'
  count: string
  until: string
}

type Fields = Record<string, string>

function toInput(form: Form, allowOverlap: boolean): AppointmentInput {
  return {
    patientId: form.patientId,
    date: form.date,
    time: form.time,
    durationMinutes: form.duration.trim() === '' ? Number.NaN : Number(form.duration),
    type: form.type,
    notes: form.notes,
    repeat: form.repeat
      ? {
          frequency: form.frequency,
          count: form.ends === 'count' ? Number(form.count) : null,
          until: form.ends === 'until' ? form.until : null,
        }
      : null,
    allowOverlap,
  }
}

/** "Serão criados N atendimentos, de ... a ..." while the series is valid (AC-2). */
function seriesPreview(form: Form) {
  if (!form.repeat || !isRealDate(form.date)) return null
  const count = form.ends === 'count' ? Number(form.count) : null
  const until = form.ends === 'until' && isRealDate(form.until) && form.until > form.date ? form.until : null
  if (form.ends === 'count' && (!Number.isInteger(count) || count! < 2 || count! > MAX_SERIES_SESSIONS)) return null
  if (form.ends === 'until' && !until) return null
  const dates = seriesDates(form.date, { frequency: form.frequency, count, until })
  if (dates.length < 2 || dates.length > MAX_SERIES_SESSIONS) return null
  return APPOINTMENT_MESSAGES.seriesPreview(dates.length, dates[0], dates[dates.length - 1])
}

function conflictText(conflict: AppointmentConflict, series: boolean) {
  const other = `${dateAndTimeRange(conflict.appointment)} · ${conflict.appointment.patientName}.`
  if (!series) return `Este horário coincide com: ${other}`
  const session = saoPauloParts(conflict.start)
  return `A sessão de ${formatDateBr(session.date)} ${session.time} coincide com: ${other}`
}

/** `/schedule/new`: one appointment or a series (SPEC-005). */
export function AppointmentFormPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const create = useCreateAppointments()
  const patients = usePatientOptions('active')
  const requested = params.get('date')
  const [form, setForm] = useState<Form>({
    patientId: '',
    date: isRealDate(requested) ? requested : todayInSaoPaulo(),
    time: '',
    duration: String(DEFAULT_DURATION_MINUTES),
    type: 'session',
    notes: '',
    repeat: false,
    frequency: 'weekly',
    ends: 'count',
    count: '4',
    until: '',
  })
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const [conflicts, setConflicts] = useState<AppointmentConflict[]>([])

  const set =
    <K extends keyof Form>(field: K) =>
    (event: { target: { value: string } }) =>
      setForm({ ...form, [field]: event.target.value as Form[K] })

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
  }

  const send = async (allowOverlap: boolean) => {
    const result = validate(appointmentSchema, toInput(form, allowOverlap))
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    setConflicts([])
    try {
      const { appointments } = await create.mutateAsync(result.data)
      navigate(`/schedule?view=day&date=${form.date}`, { state: { notice: APPOINTMENT_MESSAGES.created(appointments.length) } })
    } catch (error) {
      if (!(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500) {
        return refuse({}, AUTH_MESSAGES.unexpected)
      }
      if (error.status === 409 && Array.isArray(error.body.conflicts)) {
        return setConflicts(error.body.conflicts as AppointmentConflict[])
      }
      const hasFields = Object.keys(error.fields).length > 0
      refuse(error.fields, hasFields ? AUTH_MESSAGES.invalidData : error.message)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void send(false)
  }

  const preview = seriesPreview(form)

  return (
    <form onSubmit={handleSubmit} noValidate className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-lg font-semibold text-slate-900">Agendar atendimento</h1>

      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField label="Paciente" error={fields.patientId}>
          {(props) => (
            <select {...props} value={form.patientId} onChange={set('patientId')} className={SELECT}>
              <option value="">Escolha o paciente</option>
              {patients.data?.patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.displayName}
                </option>
              ))}
            </select>
          )}
        </ChoiceField>
        <ChoiceField label="Tipo" error={fields.type}>
          {(props) => (
            <select {...props} value={form.type} onChange={set('type')} className={SELECT}>
              {APPOINTMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {APPOINTMENT_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          )}
        </ChoiceField>
        <TextField label="Data" type="date" value={form.date} onChange={set('date')} error={fields.date} />
        <TextField label="Horário" type="time" value={form.time} onChange={set('time')} error={fields.time} hint="Horário de Brasília." />
        <TextField
          label="Duração (minutos)"
          type="number"
          min={10}
          max={480}
          value={form.duration}
          onChange={set('duration')}
          error={fields.durationMinutes}
        />
      </div>

      <ChoiceField label="Observações" error={fields.notes}>
        {(props) => <textarea {...props} value={form.notes} onChange={set('notes')} rows={3} className={`${SELECT} h-auto py-2`} />}
      </ChoiceField>

      <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
          <input type="checkbox" checked={form.repeat} onChange={(event) => setForm({ ...form, repeat: event.target.checked })} />
          Repetir
        </label>
        {form.repeat && (
          <div className="space-y-3">
            <ChoiceField label="Repetir a cada" error={fields['repeat.frequency']}>
              {(props) => (
                <select {...props} value={form.frequency} onChange={set('frequency')} className={SELECT}>
                  {FREQUENCIES.map((frequency) => (
                    <option key={frequency} value={frequency}>
                      {FREQUENCY_LABELS[frequency]}
                    </option>
                  ))}
                </select>
              )}
            </ChoiceField>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-slate-800">Termina</legend>
              <div className="flex flex-wrap items-start gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="ends" checked={form.ends === 'count'} onChange={() => setForm({ ...form, ends: 'count' })} />
                  Após
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="ends" checked={form.ends === 'until'} onChange={() => setForm({ ...form, ends: 'until' })} />
                  Em
                </label>
              </div>
              {form.ends === 'count' ? (
                <TextField
                  key="count"
                  label="Número de sessões"
                  type="number"
                  min={2}
                  max={MAX_SERIES_SESSIONS}
                  value={form.count}
                  onChange={set('count')}
                  error={fields['repeat.count']}
                />
              ) : (
                <TextField key="until" label="Data final" type="date" value={form.until} onChange={set('until')} error={fields['repeat.until']} />
              )}
            </fieldset>
            {preview && <p className="text-sm text-slate-700">{preview}</p>}
          </div>
        )}
      </fieldset>

      {conflicts.length > 0 && (
        <div role="alertdialog" aria-labelledby="clash-title" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <p id="clash-title" className="text-sm font-medium text-amber-900">
            {APPOINTMENT_MESSAGES.overlap}
          </p>
          <ul className="space-y-1 text-sm text-amber-900">
            {conflicts.map((conflict) => (
              <li key={`${conflict.start}-${conflict.appointment.id}`}>{conflictText(conflict, form.repeat)}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void send(true)} disabled={create.isPending}>
              Agendar mesmo assim
            </Button>
            <Button type="button" variant="outline" onClick={() => setConflicts([])}>
              Escolher outro horário
            </Button>
          </div>
        </div>
      )}

      {formError && <FormAlert>{formError}</FormAlert>}
      <div className="flex gap-3">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Agendando...' : 'Agendar'}
        </Button>
        <Link to="/schedule" className="self-center text-sm text-slate-600 hover:underline">
          Cancelar
        </Link>
      </div>
    </form>
  )
}

const SELECT = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm'

interface ChoiceProps {
  id: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/** A labeled select or textarea whose error is announced as its description, like TextField. */
function ChoiceField({ label, error, children }: Readonly<{ label: string; error?: string; children: (props: ChoiceProps) => ReactNode }>) {
  const id = useId()
  const descriptionId = `${id}-description`
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? descriptionId : undefined })}
      {error && (
        <p id={descriptionId} className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
