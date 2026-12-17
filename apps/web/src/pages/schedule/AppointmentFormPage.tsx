import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  APPOINTMENT_MESSAGES,
  appointmentSchema,
  AUTH_MESSAGES,
  DEFAULT_DURATION_MINUTES,
  FREQUENCIES,
  FREQUENCY_LABELS,
  isRealDate,
  checkSeries,
  MAX_SERIES_SESSIONS,
  parseFee,
  todayInSaoPaulo,
  validate,
} from '@favo/shared'
import type { AppointmentConflict, AppointmentData, AppointmentInput, Frequency } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { notifySuccess } from '@/components/ui/sonner'
import { useCreateAppointments } from '@/hooks/mutations/useAppointmentMutations'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { ChoiceField, ClashWarning, type Fields, readFailure, SELECT, SessionFields, sessionInput, type SessionForm } from './form-parts'

interface Form extends SessionForm {
  patientId: string
  fee: string
  repeat: boolean
  frequency: Frequency
  ends: 'count' | 'until'
  count: string
  until: string
}

function toInput(form: Form, allowOverlap: boolean): AppointmentInput {
  return {
    patientId: form.patientId,
    ...sessionInput(form),
    fee: parseFee(form.fee),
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
  if (form.ends === 'until' && !isRealDate(form.until)) return null
  const series = checkSeries(form.date, {
    frequency: form.frequency,
    count: form.ends === 'count' ? Number(form.count) : null,
    until: form.ends === 'until' ? form.until : null,
  })
  if ('field' in series) return null
  return APPOINTMENT_MESSAGES.seriesPreview(series.dates.length, series.dates[0], series.dates[series.dates.length - 1])
}

/** `/schedule/new`: one appointment or a series (SPEC-005), with its fee (SPEC-007). */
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
    fee: '',
    repeat: false,
    frequency: 'weekly',
    ends: 'count',
    count: '4',
    until: '',
  })
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const [conflicts, setConflicts] = useState<AppointmentConflict[]>([])
  // What was sent when the clash warning came: "Agendar mesmo assim" sends exactly that (AC-8)
  const [clashed, setClashed] = useState<AppointmentData | null>(null)

  const closeWarning = () => {
    setConflicts([])
    setClashed(null)
  }

  // A change makes the warning stale: closing it keeps a new time from going out unchecked
  const update = (next: Form) => {
    setForm(next)
    closeWarning()
  }

  const set =
    <K extends keyof Form>(field: K) =>
    (event: { target: { value: string } }) =>
      update({ ...form, [field]: event.target.value as Form[K] })

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
  }

  const save = async (payload: AppointmentData) => {
    try {
      const { appointments } = await create.mutateAsync(payload)
      notifySuccess(APPOINTMENT_MESSAGES.created(appointments.length))
      navigate(`/schedule?view=day&date=${payload.date}`)
    } catch (error) {
      const failure = readFailure(error)
      if (!('conflicts' in failure)) return refuse(failure.fields, failure.message)
      setClashed(payload)
      setConflicts(failure.conflicts)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    closeWarning()
    const result = validate(appointmentSchema, toInput(form, false))
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    void save(result.data)
  }

  const saveAnyway = () => {
    if (!clashed) return
    const payload = { ...clashed, allowOverlap: true }
    closeWarning()
    void save(payload)
  }

  const preview = seriesPreview(form)

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <h1 className="text-xl font-semibold text-ink">Agendar atendimento</h1>

      <SessionFields
        form={form}
        fields={fields}
        onChange={(changes) => update({ ...form, ...changes })}
        last={
          <TextField
            label="Valor (R$)"
            inputMode="decimal"
            value={form.fee}
            onChange={set('fee')}
            error={fields.fee}
            hint="Opcional. Em uma série, vale para todas as sessões."
          />
        }
      >
        <div className="space-y-2">
          <ChoiceField label="Paciente" error={fields.patientId ?? (patients.isError ? AUTH_MESSAGES.unexpected : undefined)}>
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
          {patients.isError && (
            <Button type="button" variant="outline" onClick={() => void patients.refetch()}>
              Tentar novamente
            </Button>
          )}
        </div>
      </SessionFields>

      <fieldset className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <label className="flex items-center gap-2 text-sm font-medium text-body">
          <input type="checkbox" checked={form.repeat} onChange={(event) => update({ ...form, repeat: event.target.checked })} />
          Repetir
        </label>
        {form.repeat && (
          <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
              <legend className="text-sm font-medium text-body">Termina</legend>
              <div className="flex flex-wrap items-start gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="ends" checked={form.ends === 'count'} onChange={() => update({ ...form, ends: 'count' })} />
                  Após
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="ends" checked={form.ends === 'until'} onChange={() => update({ ...form, ends: 'until' })} />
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
            {preview && <p className="text-sm text-body sm:col-span-full">{preview}</p>}
          </div>
        )}
      </fieldset>

      {conflicts.length > 0 && (
        <ClashWarning
          conflicts={conflicts}
          series={clashed?.repeat != null}
          confirmLabel="Agendar mesmo assim"
          pending={create.isPending}
          onConfirm={saveAnyway}
          onClose={closeWarning}
        />
      )}

      {formError && <FormAlert>{formError}</FormAlert>}
      <div className="flex gap-3">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Agendando...' : 'Agendar'}
        </Button>
        <Link to="/schedule" className="self-center text-sm text-muted hover:underline">
          Cancelar
        </Link>
      </div>
    </form>
  )
}
