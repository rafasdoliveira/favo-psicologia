import { useState, type FormEvent } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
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
  saoPauloParts,
  todayInSaoPaulo,
  validate,
} from '@favo/shared'
import type { AppointmentConflict, AppointmentData, AppointmentInput, AppointmentSummary, Frequency } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { PatientPicker } from '@/components/PatientPicker'
import { CheckField } from '@/components/ui/check-field'
import { DatePicker } from '@/components/ui/date-picker'
import { Drawer, useDrawerState } from '@/components/ui/drawer'
import { Button } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useCreateAppointments } from '@/hooks/mutations/useAppointmentMutations'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { pageBehind, useDrawerExit } from '@/hooks/useDrawerRoute'
import { FormShell } from '@/pages/care/form-shell'
import { BlockedQuestion, ChoiceField, ClashQuestion, type Fields, NotesField, readFailure, SessionFields, sessionInput, type SessionForm } from './form-parts'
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

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const ID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i

/** What the address brings; what is not valid is left out (SPEC-023, AC-12). */
function formOfAddress(params: URLSearchParams): Form {
  const date = params.get('date')
  const time = params.get('time') ?? ''
  const patientId = params.get('patientId') ?? ''
  return {
    patientId: ID.test(patientId) ? patientId : '',
    date: isRealDate(date) ? date : todayInSaoPaulo(),
    time: TIME.test(time) ? time : '',
    duration: String(DEFAULT_DURATION_MINUTES),
    type: 'session',
    notes: '',
    fee: '',
    repeat: false,
    frequency: 'weekly',
    ends: 'count',
    count: '4',
    until: '',
  }
}

/** `/schedule/new`, over the page it was opened from: one appointment or a series, with its fee (SPEC-005, SPEC-007, SPEC-023). */
export function NewAppointmentDrawer() {
  const { close, leaveTo } = useDrawerExit('/schedule')
  const behind = pageBehind(useLocation(), '/schedule')
  /** The schedule at the first one, in the view she was using; a filter that would hide it goes away (AC-13). */
  const showInSchedule = ({ start, patientId }: AppointmentSummary) => {
    const params = new URLSearchParams(behind.pathname === '/schedule' ? behind.search : '')
    params.set('date', saoPauloParts(start).date)
    if (params.get('patientId') !== patientId) params.delete('patientId')
    leaveTo(`/schedule?${params}`)
  }
  return (
    <Drawer title="Agendar atendimento" onClose={close}>
      <NewAppointment onCreated={showInSchedule} />
    </Drawer>
  )
}

function NewAppointment({ onCreated }: Readonly<{ onCreated: (first: AppointmentSummary) => void }>) {
  const [params] = useSearchParams()
  const create = useCreateAppointments()
  const patients = usePatientOptions('active')
  const [first] = useState(() => formOfAddress(params))
  const [form, setForm] = useState(first)
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const [refusals, setRefusals] = useState(0)
  // What was sent when the clash came: "Agendar mesmo assim" sends exactly that (SPEC-005, AC-8)
  const [clash, setClash] = useState<{ payload: AppointmentData; conflicts: AppointmentConflict[] } | null>(null)
  // The series refused for having sessions on blocked days, with what the API said
  const [blocked, setBlocked] = useState<{ payload: AppointmentData; message: string } | null>(null)
  useDrawerState({ unsaved: JSON.stringify(form) !== JSON.stringify(first), busy: create.isPending })

  const change = (changes: Partial<Form>) => setForm((current) => ({ ...current, ...changes }))

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
    setRefusals((count) => count + 1)
  }

  const save = async (payload: AppointmentData) => {
    setClash(null)
    setBlocked(null)
    setFields({})
    setFormError('')
    try {
      const { appointments } = await create.mutateAsync(payload)
      notifySuccess(APPOINTMENT_MESSAGES.created(appointments.length))
      onCreated(appointments[0])
    } catch (error) {
      const failure = readFailure(error)
      if ('conflicts' in failure) setClash({ payload, conflicts: failure.conflicts })
      else if (failure.blocked && payload.repeat) setBlocked({ payload, message: failure.message })
      else refuse(failure.fields, failure.message)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const result = validate(appointmentSchema, toInput(form, false))
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    void save(result.data)
  }

  const dates = seriesDates(form)

  return (
    <>
      <FormShell submitLabel="Agendar" pendingLabel="Agendando..." pending={create.isPending} formError={formError} refusals={refusals} onSubmit={handleSubmit}>
        <div className="space-y-2">
          <ChoiceField label="Paciente" error={fields.patientId ?? (patients.isError ? AUTH_MESSAGES.unexpected : undefined)}>
            {(props) => <PatientPicker {...props} status="active" patients={patients} value={form.patientId} onChange={(patientId) => change({ patientId })} />}
          </ChoiceField>
          {patients.isError && (
            <Button type="button" variant="outline" onClick={() => void patients.refetch()}>
              Tentar novamente
            </Button>
          )}
        </div>
        <SessionFields form={form} fields={fields} onChange={change}>
          <TextField
            label="Valor (R$)"
            inputMode="decimal"
            value={form.fee}
            onChange={(event) => change({ fee: event.target.value })}
            error={fields.fee}
            hint={form.repeat ? 'Opcional. Vale para todas as sessões.' : 'Opcional.'}
          />
        </SessionFields>
        <CheckField label="Repetir" checked={form.repeat} onChange={(repeat) => change({ repeat })} />
        {form.repeat && <Repetition form={form} fields={fields} onChange={change} />}
        {/* "Serão criados N atendimentos, de ... a ..." while the series is valid (SPEC-005, AC-2) */}
        {dates && <p className="text-sm text-body">{APPOINTMENT_MESSAGES.seriesPreview(dates.length, dates[0], dates[dates.length - 1])}</p>}
        <OutsideHours form={form} dates={dates ?? undefined} />
        <NotesField form={form} fields={fields} onChange={change} />
      </FormShell>
      {clash && (
        <ClashQuestion
          conflicts={clash.conflicts}
          series={clash.payload.repeat !== null}
          confirmLabel="Agendar mesmo assim"
          onConfirm={() => void save({ ...clash.payload, allowOverlap: true })}
          onClose={() => setClash(null)}
        />
      )}
      {blocked && (
        <BlockedQuestion message={blocked.message} onConfirm={() => void save({ ...blocked.payload, skipBlocked: true })} onClose={() => setBlocked(null)} />
      )}
    </>
  )
}

interface RepetitionProps {
  form: Form
  fields: Fields
  onChange: (changes: Partial<Form>) => void
}

/** How often, and until when: a number of sessions or a date (SPEC-005, AC-3 to AC-5). */
function Repetition({ form, fields, onChange }: Readonly<RepetitionProps>) {
  return (
    <>
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <legend className="float-left mr-4 w-full text-sm font-semibold text-ink sm:w-auto">Termina</legend>
        {(['count', 'until'] as const).map((ends) => (
          <label key={ends} className="flex min-h-9 items-center gap-2 text-sm text-body">
            <input type="radio" name="ends" checked={form.ends === ends} onChange={() => onChange({ ends })} className="accent-primary" />
            {ends === 'count' ? 'Após um número de sessões' : 'Em uma data'}
          </label>
        ))}
      </fieldset>
      <div className="grid items-start gap-3 min-[430px]:grid-cols-2">
        <ChoiceField label="Repetir a cada" error={fields['repeat.frequency']}>
          {(props) => <Select {...props} value={form.frequency} options={FREQUENCY_OPTIONS} onChange={(frequency) => onChange({ frequency })} />}
        </ChoiceField>
        {form.ends === 'count' ? (
          <TextField
            key="count"
            label="Número de sessões"
            type="number"
            min={2}
            max={MAX_SERIES_SESSIONS}
            value={form.count}
            onChange={(event) => onChange({ count: event.target.value })}
            error={fields['repeat.count']}
          />
        ) : (
          <ChoiceField label="Data final" error={fields['repeat.until']}>
            {(props) => <DatePicker {...props} label="Data final" value={form.until} onChange={(until) => onChange({ until })} />}
          </ChoiceField>
        )}
      </div>
    </>
  )
}
