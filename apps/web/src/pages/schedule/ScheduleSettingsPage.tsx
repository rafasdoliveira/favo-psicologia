import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { addDays, AUTH_MESSAGES, reminderSentence, SCHEDULE_SETTINGS_MESSAGES, scheduleSettingsSchema, todayInSaoPaulo, validate, WEEKDAYS } from '@favo/shared'
import type { ReminderDays, ScheduleSettings, ScheduleSettingsData } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { BackLink } from '@/components/BackLink'
import { LoadFailure } from '@/components/LoadFailure'
import { CheckField } from '@/components/ui/check-field'
import { Button, Input } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useSaveScheduleSettings } from '@/hooks/mutations/useScheduleMutations'
import { useScheduleSettingsQuery } from '@/hooks/queries/useSchedule'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { failureOf } from '@/pages/account/failure'
import { useFocusAfterSaving } from '@/pages/account/useFocusAfterSaving'
import { ChoiceField } from './form-parts'

const LEAVE = { description: SCHEDULE_SETTINGS_MESSAGES.leave, stay: 'Continuar editando' }
const FIRST_HOURS = { start: '08:00', end: '18:00' }
const DAYS_OPTIONS = [
  { value: '1', label: '1 dia antes' },
  { value: '2', label: '2 dias antes' },
] as const
const ANSWER_OPTIONS = [
  { value: 'ask', label: 'Pedir confirmação' },
  { value: 'remind', label: 'Só lembrar' },
] as const

/** `/schedule/settings`: the working hours (SPEC-030) and the reminders (SPEC-031). */
export function ScheduleSettingsPage() {
  const settings = useScheduleSettingsQuery()
  return (
    <div className="space-y-4">
      <BackLink to="/schedule">Agenda</BackLink>
      <h1 className="page-title">Horários e lembretes</h1>
      {settings.data ? (
        <SettingsForm settings={settings.data} />
      ) : settings.isError ? (
        <LoadFailure onRetry={() => void settings.refetch()} />
      ) : (
        <p className="text-sm text-muted">Carregando...</p>
      )}
    </div>
  )
}

function SettingsForm({ settings }: Readonly<{ settings: ScheduleSettings }>) {
  const save = useSaveScheduleSettings()
  // Only what she changed: the rest follows what is stored
  const [typed, setTyped] = useState<Partial<ScheduleSettingsData>>({})
  /** The days whose hours were refused. */
  const [refused, setRefused] = useState<number[]>([])
  const [formError, setFormError] = useState('')
  const { form, focusAfter } = useFocusAfterSaving(save.isPending)
  const { workingHours, reminders } = { ...settings, ...typed }
  useUnsavedChanges(Object.keys(typed).length > 0, LEAVE)

  const changeReminders = (changes: Partial<ScheduleSettingsData['reminders']>) => setTyped({ ...typed, reminders: { ...reminders, ...changes } })
  const setHours = (weekday: number, hours: { start: string; end: string } | null) => {
    const next = workingHours.filter((day) => day.weekday !== weekday)
    if (hours) next.push({ weekday, ...hours })
    setTyped({ ...typed, workingHours: next.sort((a, b) => a.weekday - b.weekday) })
  }

  // The API and the schema name a day by its position in what was sent
  const refuse = (fields: Record<string, string>, message: string) => {
    setRefused(workingHours.filter((_, index) => Object.keys(fields).some((field) => field.startsWith(`workingHours.${index}.`))).map((day) => day.weekday))
    setFormError(message)
    focusAfter('refused')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const result = validate(scheduleSettingsSchema, { workingHours, reminders })
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    setRefused([])
    setFormError('')
    save.mutate(result.data, {
      onSuccess: () => {
        setTyped({})
        focusAfter('saved')
        notifySuccess(SCHEDULE_SETTINGS_MESSAGES.saved)
      },
      onError: (error) => {
        const failure = failureOf(error)
        refuse(failure.fields, failure.message)
      },
    })
  }

  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="space-y-4">
      <fieldset disabled={save.isPending} className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        <Section title="Horários de atendimento" hint="Fora deles a agenda avisa, mas deixa marcar.">
          <div className="space-y-2">
            {WEEKDAYS.map(({ weekday, label }) => (
              <DayHours
                key={weekday}
                label={label}
                hours={workingHours.find((day) => day.weekday === weekday)}
                error={refused.includes(weekday) ? SCHEDULE_SETTINGS_MESSAGES.end : undefined}
                onChange={(hours) => setHours(weekday, hours)}
              />
            ))}
          </div>
        </Section>
        <Section title="Lembretes ao paciente">
          {settings.remindersAvailable ? (
            <Reminders reminders={reminders} professionalName={settings.professionalName} onChange={changeReminders} />
          ) : (
            <p className="text-sm text-muted">{SCHEDULE_SETTINGS_MESSAGES.remindersUnavailable}</p>
          )}
        </Section>
      </fieldset>
      {formError && <FormAlert>{formError}</FormAlert>}
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? 'Salvando...' : 'Salvar'}
      </Button>
    </form>
  )
}

interface RemindersProps {
  reminders: ScheduleSettingsData['reminders']
  professionalName: string
  onChange: (changes: Partial<ScheduleSettingsData['reminders']>) => void
}

function Reminders({ reminders, professionalName, onChange }: Readonly<RemindersProps>) {
  return (
    <>
      <CheckField label="Enviar lembrete por e-mail" checked={reminders.enabled} onChange={(enabled) => onChange({ enabled })} />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <ChoiceField label="Quando enviar">
          {(props) => (
            <Select
              {...props}
              value={String(reminders.daysBefore)}
              options={DAYS_OPTIONS}
              onChange={(days) => onChange({ daysBefore: Number(days) as ReminderDays })}
            />
          )}
        </ChoiceField>
        <ChoiceField label="Resposta">
          {(props) => (
            <Select
              {...props}
              value={reminders.asksAnswer ? 'ask' : 'remind'}
              options={ANSWER_OPTIONS}
              onChange={(answer) => onChange({ asksAnswer: answer === 'ask' })}
            />
          )}
        </ChoiceField>
      </div>
      <div className="space-y-1 text-sm">
        <h3 className="font-medium text-ink">O que o paciente lê</h3>
        <p className="rounded-lg bg-canvas p-3 text-body">
          Olá, Beatriz. {reminderSentence(professionalName, addDays(todayInSaoPaulo(), reminders.daysBefore), '09:00')}
        </p>
        <p className="text-muted">O e-mail não cita psicologia nem o tipo de atendimento.</p>
      </div>
      <div className="space-y-1 text-sm">
        <h3 className="font-medium text-ink">Quem recebe</h3>
        <p className="text-body">Pacientes que aceitaram receber. No caso de menor de idade, o responsável.</p>
        <p className="text-muted">Marque "Aceita receber lembretes por e-mail" no cadastro de cada paciente que aceitou.</p>
      </div>
    </>
  )
}

interface DayHoursProps {
  label: string
  /** Undefined on a day she does not work. */
  hours?: { start: string; end: string }
  error?: string
  onChange: (hours: { start: string; end: string } | null) => void
}

function DayHours({ label, hours, error, onChange }: Readonly<DayHoursProps>) {
  // Of a day just unmarked, so that marking it again, as after a slip, does not lose them
  const last = useRef(FIRST_HOURS)
  const toggle = (checked: boolean) => {
    if (hours) last.current = hours
    onChange(checked ? last.current : null)
  }
  const errorId = useId()
  const time = (side: 'start' | 'end', name: string) =>
    hours && (
      <Input
        type="time"
        aria-label={`${label}, ${name}`}
        value={hours[side]}
        onChange={(event) => onChange({ start: hours.start, end: hours.end, [side]: event.target.value })}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="w-32 px-2"
      />
    )
  return (
    <fieldset aria-label={label} className="min-w-0 space-y-1">
      <div className="flex min-h-[2.875rem] flex-wrap items-center gap-x-3 gap-y-1">
        <div className="w-24">
          <CheckField label={label} checked={hours !== undefined} onChange={toggle} />
        </div>
        {hours ? (
          <div className="flex items-center gap-1.5 text-sm text-muted">
            {time('start', 'início')}
            <span aria-hidden="true">às</span>
            {time('end', 'fim')}
          </div>
        ) : (
          <span className="text-sm text-muted">Não atende</span>
        )}
      </div>
      {error && (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}

function Section({ title, hint, children }: Readonly<{ title: string; hint?: string; children: ReactNode }>) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <div className="space-y-1">
        <h2 id={titleId} className="text-sm font-semibold text-ink">
          {title}
        </h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}
