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
import { PatientPicker } from '@/components/PatientPicker'
import { DatePicker } from '@/components/ui/date-picker'
import { Button } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { notifySuccess } from '@/components/ui/sonner'
import { useCreateAppointments } from '@/hooks/mutations/useAppointmentMutations'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { BlockedWarning, ChoiceField, ClashWarning, type Fields, readFailure, SessionFields, sessionInput, type SessionForm } from './form-parts'
import { OutsideHours } from './OutsideHours'

const FREQUENCY_OPTIONS = FREQUENCIES.map((value) => ({ value, label: FREQUENCY_LABELS[value] }))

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

/** The dates of the series while it is valid; null without one. */
function seriesDates(form: Form) {
  if (!form.repeat || !isRealDate(form.date)) return null
  if (form.ends === 'until' && !isRealDate(form.until)) return null
  const series = checkSeries(form.date, {
    frequency: form.frequency,
    count: form.ends === 'count' ? Number(form.count) : null,
    until: form.ends === 'until' ? form.until : null,
  })
  return 'field' in series ? null : series.dates
}

/** `/schedule/new`: one appointment or a series (SPEC-005), with its fee (SPEC-007). */
export function AppointmentFormPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const create = useCreateAppointments()
  const patients = usePatientOptions('active')
  const requested = params.get('date')
  const [form, setForm] = useState<Form>({
    patientId: params.get('patientId') ?? '',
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

  // The series refused for having sessions on blocked days, with what the API said
  const [blocked, setBlocked] = useState<{ payload: AppointmentData; message: string } | null>(null)

  const closeWarning = () => {
    setBlocked(null)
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
      if ('blocked' in failure && payload.repeat) return setBlocked({ payload, message: failure.message })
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

  const scheduleWithoutBlocked = () => {
    if (!blocked) return
    closeWarning()
    void save({ ...blocked.payload, skipBlocked: true })
  }

  const dates = seriesDates(form)

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <h1 className="page-title">Agendar atendimento</h1>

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
            {(props) => <PatientPicker {...props} status="active" patients={patients} value={form.patientId} onChange={(patientId) => update({ ...form, patientId })} />}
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
              {(props) => <Select {...props} value={form.frequency} options={FREQUENCY_OPTIONS} onChange={(frequency) => update({ ...form, frequency })} />}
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
                <ChoiceField label="Data final" error={fields['repeat.until']}>
                  {(props) => <DatePicker {...props} label="Data final" value={form.until} onChange={(until) => update({ ...form, until })} />}
                </ChoiceField>
              )}
            </fieldset>
            {/* "Serão criados N atendimentos, de ... a ..." while the series is valid (AC-2) */}
            {dates && (
              <p className="text-sm text-body sm:col-span-full">{APPOINTMENT_MESSAGES.seriesPreview(dates.length, dates[0], dates[dates.length - 1])}</p>
            )}
          </div>
        )}
      </fieldset>

      <OutsideHours form={form} dates={dates ?? undefined} />

      {blocked && (
        <BlockedWarning message={blocked.message} pending={create.isPending} onConfirm={scheduleWithoutBlocked} onClose={closeWarning} />
      )}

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
