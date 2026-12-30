import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { addDays, APPOINTMENT_MESSAGES, isBlockedDay, isRealDate, REMINDER_ANSWER_LABELS, REMINDER_MESSAGES, saoPauloParts, todayInSaoPaulo, weekDays } from '@favo/shared'
import type { AppointmentSummary, ScheduleBlock } from '@favo/shared'
import { buttonLink } from '@/components/auth/AuthLayout'
import { dismissNotices, notifyWarning } from '@/components/ui/sonner'
import { LoadFailure } from '@/components/LoadFailure'
import { PatientFilter } from '@/components/PatientPicker'
import { Button } from '@/components/ui/index'
import { useMarkDeclinedSeen } from '@/hooks/mutations/useScheduleMutations'
import { useAppointmentsQuery } from '@/hooks/queries/useAppointments'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { useDeclinedRemindersQuery, useScheduleBlocksQuery } from '@/hooks/queries/useSchedule'
import { cn } from '@/lib/utils'
import { BlockDialog } from './BlockDialog'
import { BlockInDay } from './BlockDetails'
import { dayLabel, scheduleLabel, shortDay, timeRange, typeLabel } from './format'

type View = 'week' | 'day'

/** Says, once, who answered a reminder saying that they are not coming (SPEC-031, AC-17). */
function useDeclinedNotices() {
  const { data } = useDeclinedRemindersQuery()
  const { mutate: markSeen } = useMarkDeclinedSeen()
  // Shown already: marking them may still be on its way, or have failed
  const shown = useRef(new Set<string>())
  useEffect(() => {
    const reminders = data?.reminders.filter(({ id }) => !shown.current.has(id)) ?? []
    if (reminders.length === 0) return
    for (const { id, patientName, byGuardian, start } of reminders) {
      shown.current.add(id)
      notifyWarning(REMINDER_MESSAGES.declined({ patientName, byGuardian, day: shortDay(start) }), id)
    }
    markSeen(reminders.map(({ id }) => id))
  }, [data, markSeen])
}

/** `/schedule`: the week or the day, in Brasília time (SPEC-005, AC-12 to AC-16), with the cancelled ones (SPEC-006, AC-5) and the payments (SPEC-007, AC-15) and the blocks (SPEC-030). */
export function SchedulePage() {
  useDeclinedNotices()
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'day' ? 'day' : 'week'
  const requested = params.get('date')
  const date = isRealDate(requested) ? requested : todayInSaoPaulo()
  const patientId = params.get('patientId') || null
  const days = view === 'week' ? weekDays(date) : [date]

  const query = useAppointmentsQuery({ from: days[0], to: days[days.length - 1], patientId })
  // Of the whole account, whatever the patient in the filter
  const blocks = useScheduleBlocksQuery({ from: days[0], to: days[days.length - 1] })
  const patients = usePatientOptions('all')
  const [blocking, setBlocking] = useState(false)
  const failed = [query, blocks, patients].filter((read) => read.isError)

  const go = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    dismissNotices()
    setParams(next)
  }
  const step = view === 'week' ? 7 : 1
  const appointments = query.data?.appointments ?? []
  const byDay = (day: string) => appointments.filter((a) => saoPauloParts(a.start).date === day)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Agenda</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/schedule/settings" className="text-sm text-link hover:underline">
            Horários e lembretes
          </Link>
          <Button variant="outline" onClick={() => setBlocking(true)}>
            Bloquear horário
          </Button>
          <Link to={`/schedule/new?date=${date}`} className={cn(buttonLink, 'w-auto')}>
            Novo atendimento
          </Link>
        </div>
      </div>
      {blocking && <BlockDialog date={date} onClose={() => setBlocking(false)} />}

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
        <div className="w-full space-y-1.5 sm:ml-auto sm:w-64">
          <PatientFilter patients={patients} patientId={patientId} onChange={(chosen) => go({ patientId: chosen })} />
        </div>
      </div>

      {(query.isPending || blocks.isPending) && <p className="text-sm text-muted">Carregando...</p>}
      {failed.length > 0 && <LoadFailure onRetry={() => failed.forEach((read) => void read.refetch())} />}
      {query.isSuccess && appointments.length === 0 && (
        <div className="space-y-3 rounded-lg border border-dashed border-line p-6 text-center">
          <p className="text-sm text-muted">{view === 'week' ? APPOINTMENT_MESSAGES.emptyWeek : APPOINTMENT_MESSAGES.emptyDay}</p>
          <Link to={`/schedule/new?date=${date}`} className={cn(buttonLink, 'w-auto px-6')}>
            Agendar atendimento
          </Link>
        </div>
      )}

      {/* Without the blocks, a blocked day would look free (SPEC-030, AC-22) */}
      {query.data && blocks.data && (
        <div className={cn('grid gap-3', view === 'week' && 'lg:grid-cols-7')}>
          {days.map((day) => (
            <Day key={day} day={day} appointments={byDay(day)} blocks={blocks.data.blocks.filter((block) => isBlockedDay(block, day))} />
          ))}
        </div>
      )}
    </div>
  )
}

function Day({ day, appointments, blocks }: Readonly<{ day: string; appointments: AppointmentSummary[]; blocks: ScheduleBlock[] }>) {
  const label = dayLabel(day)
  const title = useRef<HTMLHeadingElement>(null)
  // The block that opened the window leaves with it, and the focus would be lost. The window holds the focus until it
  // is gone, which may be after the list loads again
  const [unblocked, setUnblocked] = useState(false)
  useEffect(() => {
    if (!unblocked) return
    title.current?.focus()
    if (document.activeElement === title.current) setUnblocked(false)
  }, [unblocked, blocks.length])
  return (
    <section aria-label={label} className="min-h-[4rem] rounded-xl border border-line bg-surface p-2">
      <h2 ref={title} tabIndex={-1} className="mb-2 text-xs font-semibold capitalize text-muted focus:outline-none">{label}</h2>
      <ul className="space-y-1">
        {blocks.map((block) => (
          <li key={block.id}>
            <BlockInDay block={block} onRemoved={() => setUnblocked(true)} />
          </li>
        ))}
        {appointments.map((appointment) => (
          <li key={appointment.id}>
            <Link
              to={`/schedule/${appointment.id}`}
              className={cn(
                'block rounded px-2 py-1 text-xs hover:bg-canvas',
                appointment.status === 'cancelled' ? 'text-muted line-through' : 'bg-primary-soft/60 text-body',
              )}
            >
              {timeRange(appointment)}
              {appointment.reminderAnswer && `, ${REMINDER_ANSWER_LABELS[appointment.reminderAnswer]}`} · {appointment.patientName} · {typeLabel(appointment)}
              {/* inline-block keeps the line of the cancelled text out of the label */}
              {scheduleLabel(appointment) && <span className="ml-1 inline-block font-medium text-muted">{scheduleLabel(appointment)}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
