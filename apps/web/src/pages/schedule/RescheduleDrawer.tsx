import { useId, useState, type FormEvent } from 'react'
import { APPOINTMENT_MESSAGES, appointmentChangeSchema, AUTH_MESSAGES, formatDateBr, saoPauloParts, validate } from '@favo/shared'
import type { Appointment, AppointmentChangeData, AppointmentConflict } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { Drawer, useDrawerState } from '@/components/ui/drawer'
import { dismissNotices } from '@/components/ui/sonner'
import { useChangeAppointment } from '@/hooks/mutations/useAppointmentMutations'
import { FormShell } from '@/pages/care/form-shell'
import { ClashQuestion, type Fields, Item, NotesField, readFailure, ScopeQuestion, SessionFields, sessionInput, SessionItems, type SessionForm } from './form-parts'
import { OutsideHours } from './OutsideHours'

interface RescheduleDrawerProps {
  appointment: Appointment
  /** Loads the appointment as it is now; undefined when it fails. */
  loadCurrent: () => Promise<Appointment | undefined>
  onSaved: (changed: number) => void
  /** Cancelled in another tab or device since it was opened: there is nothing left to edit (SPEC-006, AC-7). */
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

/** Over the page of the session: changes it or, in a series, also the following ones (SPEC-006, SPEC-023, AC-15 to AC-17). */
export function RescheduleDrawer({ onClose, ...props }: Readonly<RescheduleDrawerProps>) {
  return (
    <Drawer title="Remarcar atendimento" onClose={onClose}>
      <RescheduleForm {...props} />
    </Drawer>
  )
}

function RescheduleForm({ appointment, loadCurrent, onSaved, onCancelledMeanwhile }: Readonly<Omit<RescheduleDrawerProps, 'onClose'>>) {
  const change = useChangeAppointment(appointment.id)
  const [form, setForm] = useState<SessionForm>(() => formOf(appointment))
  // What the form was filled in from: the appointment may load again behind it without her seeing it (#44)
  const [opened, setOpened] = useState(appointment)
  // The current data, asked for when the change is refused for being out of date
  const [current, setCurrent] = useState<'loading' | 'failed' | 'shown' | null>(null)
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const [refusals, setRefusals] = useState(0)
  // Valid data waiting for "Somente este" or "Este e os seguintes"
  const [unscoped, setUnscoped] = useState<AppointmentChangeData | null>(null)
  // What was sent when the clash came: "Salvar mesmo assim" sends exactly that (SPEC-006, AC-4)
  const [clash, setClash] = useState<{ data: AppointmentChangeData; conflicts: AppointmentConflict[] } | null>(null)
  useDrawerState({ unsaved: JSON.stringify(form) !== JSON.stringify(formOf(opened)), busy: change.isPending })

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
    setRefusals((count) => count + 1)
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
    setUnscoped(null)
    setClash(null)
    setFields({})
    setFormError('')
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
    dismissNotices()
    const result = validate(appointmentChangeSchema, { ...sessionInput(form), scope: 'this', revision: opened.revision })
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    if (appointment.seriesId) setUnscoped(result.data)
    else void save(result.data)
  }

  const edit = (changes: Partial<SessionForm>) => setForm((typed) => ({ ...typed, ...changes }))
  const { date, time } = saoPauloParts(opened.start)
  return (
    <>
      <FormShell submitLabel="Salvar" pending={change.isPending || current === 'loading'} formError={formError} refusals={refusals} onSubmit={handleSubmit}>
        <p className="text-base text-body [overflow-wrap:anywhere]">
          {appointment.patientName}. Hoje está em {formatDateBr(date)}, às {time}.
        </p>
        <fieldset disabled={change.isPending} className="min-w-0 space-y-5">
          <SessionFields form={form} fields={fields} onChange={edit} />
          <NotesField form={form} fields={fields} onChange={edit} />
        </fieldset>
        <OutsideHours form={form} />
        <div aria-live="polite" className="empty:hidden">
          {current === 'loading' && <p className="text-sm text-muted">Carregando os dados atuais...</p>}
          {current === 'shown' && <CurrentData appointment={opened} />}
        </div>
        {current === 'failed' && <LoadFailure onRetry={() => void showCurrent()} />}
      </FormShell>
      {unscoped && <ScopeQuestion onChoose={(scope) => void save({ ...unscoped, scope })} onClose={() => setUnscoped(null)} />}
      {clash && (
        <ClashQuestion
          conflicts={clash.conflicts}
          series={clash.data.scope === 'following'}
          confirmLabel="Salvar mesmo assim"
          onConfirm={() => void save({ ...clash.data, allowOverlap: true })}
          onClose={() => setClash(null)}
        />
      )}
    </>
  )
}

/** The appointment as it is now, to decide with it on the screen before saving again (#44). */
function CurrentData({ appointment }: Readonly<{ appointment: Appointment }>) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="space-y-3 rounded-xl bg-canvas p-4">
      <h3 id={titleId} className="text-sm font-semibold text-ink">
        Dados atuais do atendimento
      </h3>
      <p className="text-sm text-body">
        Os campos que você não alterou já mostram estes dados. Ao salvar, o que você digitou substitui o que está aqui.
      </p>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <SessionItems appointment={appointment} />
        <Item label="Observações" value={appointment.notes ?? '—'} />
      </dl>
    </section>
  )
}
