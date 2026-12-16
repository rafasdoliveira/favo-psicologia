import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { addDays, APPOINTMENT_MESSAGES, isRealDate, saoPauloParts, todayInSaoPaulo, weekDays } from '@favo/shared'
import type { AppointmentSummary } from '@favo/shared'
import { buttonLink, Notice } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { Button, Label } from '@/components/ui/index'
import { useAppointmentsQuery } from '@/hooks/queries/useAppointments'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { cn } from '@/lib/utils'
import { dayLabel, scheduleLabel, timeRange, typeLabel } from './format'

type View = 'week' | 'day'

/** `/schedule`: the week or the day, in Brasília time (SPEC-005, AC-12 to AC-16), with the cancelled ones (SPEC-006, AC-5) and the payments (SPEC-007, AC-15). */
export function SchedulePage() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  // The scheduling leaves its message; kept once and taken out of the history, which a reload would show again
  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice)
  useEffect(() => {
    if (location.state) navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null })
  }, [location, navigate])
  const view: View = params.get('view') === 'day' ? 'day' : 'week'
  const requested = params.get('date')
  const date = isRealDate(requested) ? requested : todayInSaoPaulo()
  const patientId = params.get('patientId') || null
  const days = view === 'week' ? weekDays(date) : [date]

  const query = useAppointmentsQuery({ from: days[0], to: days[days.length - 1], patientId })
  const patients = usePatientOptions('all')
  const failed = [query, patients].filter((read) => read.isError)

  const go = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setNotice(undefined)
    setParams(next)
  }
  const step = view === 'week' ? 7 : 1
  const appointments = query.data?.appointments ?? []
  const byDay = (day: string) => appointments.filter((a) => saoPauloParts(a.start).date === day)

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-900">Agenda</h1>
        <Link to={`/schedule/new?date=${date}`} className={cn(buttonLink, 'w-auto')}>
          Novo atendimento
        </Link>
      </div>
      {notice && <Notice>{notice}</Notice>}

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex gap-1">
          {(['week', 'day'] as const).map((option) => (
            <Button
              key={option}
              variant={view === option ? 'default' : 'outline'}
              aria-pressed={view === option}
              onClick={() => go({ view: option === 'day' ? 'day' : null, date })}
            >
              {option === 'week' ? 'Semana' : 'Dia'}
            </Button>
          ))}
        </div>
        <Button variant="outline" onClick={() => go({ date: null })}>
          Hoje
        </Button>
        <Button variant="outline" onClick={() => go({ date: addDays(date, -step) })}>
          Anterior
        </Button>
        <Button variant="outline" onClick={() => go({ date: addDays(date, step) })}>
          Próxima
        </Button>
        <div className="ml-auto space-y-1.5">
          <Label htmlFor="schedule-patient">Filtrar por paciente</Label>
          <select
            id="schedule-patient"
            value={patientId ?? ''}
            onChange={(event) => go({ patientId: event.target.value || null })}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
          >
            <option value="">Todos os pacientes</option>
            {/* Without its option, the select would read "Todos os pacientes" over the schedule of one */}
            {patientId && !patients.data?.patients.some((patient) => patient.id === patientId) && (
              <option value={patientId}>Paciente selecionado</option>
            )}
            {patients.data?.patients.map((patient) => (
              <option key={patient.id} value={patient.id}>
                {patient.displayName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {query.isPending && <p className="text-sm text-slate-500">Carregando...</p>}
      {failed.length > 0 && <LoadFailure onRetry={() => failed.forEach((read) => void read.refetch())} />}
      {query.isSuccess && appointments.length === 0 && (
        <div className="space-y-3 rounded-lg border border-dashed border-slate-200 p-6 text-center">
          <p className="text-sm text-slate-600">{view === 'week' ? APPOINTMENT_MESSAGES.emptyWeek : APPOINTMENT_MESSAGES.emptyDay}</p>
          <Link to={`/schedule/new?date=${date}`} className={cn(buttonLink, 'w-auto px-6')}>
            Agendar atendimento
          </Link>
        </div>
      )}

      {query.data && (
        <div className={cn('grid gap-3', view === 'week' && 'md:grid-cols-7')}>
          {days.map((day) => (
            <Day key={day} day={day} appointments={byDay(day)} />
          ))}
        </div>
      )}
    </div>
  )
}

function Day({ day, appointments }: Readonly<{ day: string; appointments: AppointmentSummary[] }>) {
  const label = dayLabel(day)
  return (
    <section aria-label={label} className="min-h-[4rem] rounded-lg border border-slate-200 bg-white p-2">
      <h2 className="mb-2 text-xs font-semibold capitalize text-slate-600">{label}</h2>
      <ul className="space-y-1">
        {appointments.map((appointment) => (
          <li key={appointment.id}>
            <Link
              to={`/schedule/${appointment.id}`}
              className={cn(
                'block rounded px-2 py-1 text-xs hover:bg-slate-50',
                appointment.status === 'cancelled' ? 'text-slate-400 line-through' : 'bg-verde-claro/30 text-slate-800',
              )}
            >
              {timeRange(appointment)} · {appointment.patientName} · {typeLabel(appointment)}
              {/* inline-block keeps the line of the cancelled text out of the label */}
              {scheduleLabel(appointment) && <span className="ml-1 inline-block font-medium text-slate-600">{scheduleLabel(appointment)}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
