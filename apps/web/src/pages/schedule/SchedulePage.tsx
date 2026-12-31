import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { addDays, APPOINTMENT_MESSAGES, isRealDate, todayInSaoPaulo, weekDays } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { PatientFilter } from '@/components/PatientPicker'
import { Button, buttonStyles } from '@/components/ui/index'
import { dismissNotices } from '@/components/ui/sonner'
import { useAppointmentsQuery } from '@/hooks/queries/useAppointments'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { useDeclinedRemindersQuery, useScheduleBlocksQuery } from '@/hooks/queries/useSchedule'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { useRememberedList } from '@/hooks/useListMemory'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'
import { DeclinedReminders } from './DeclinedReminders'
import { dayLabel } from './format'
import { dayTitle, monthTitle, weekdayShort, weekTitle } from './grid'
import { type GridLayout, ScheduleGrid } from './ScheduleGrid'
import { useNow } from './useNow'

const STEPS = {
  week: { days: 7, back: 'Semana anterior', forward: 'Próxima semana' },
  day: { days: 1, back: 'Dia anterior', forward: 'Próximo dia' },
  // The days of the week are in their own buttons
  phone: { days: 7, back: 'Semana anterior', forward: 'Próxima semana' },
} as const

function titleOf(layout: GridLayout, date: string, today: string) {
  if (layout === 'phone') return monthTitle(date, today)
  return layout === 'week' ? weekTitle(weekDays(date)[0], today) : dayTitle(date, today)
}

/**
 * `/schedule`: the week or the day in a grid, in Brasília time (SPEC-023), with the blocks (SPEC-030) and who is not coming
 * (SPEC-031). On the phone, always one day.
 */
export function SchedulePage() {
  useRememberedList()
  const [params, setParams] = useSearchParams()
  const wide = useWideScreen()
  const now = useNow()
  const today = todayInSaoPaulo(now)
  const layout = wide ? (params.get('view') === 'day' ? 'day' : 'week') : 'phone'
  const requested = params.get('date')
  const date = isRealDate(requested) ? requested : today
  const patientId = params.get('patientId') || null
  const week = weekDays(date)
  const days = layout === 'week' ? week : [date]

  const query = useAppointmentsQuery({ from: days[0], to: days[days.length - 1], patientId })
  // Of the whole account, whatever the patient in the filter
  const blocks = useScheduleBlocksQuery({ from: days[0], to: days[days.length - 1] })
  const patients = usePatientOptions('all')
  const declined = useDeclinedRemindersQuery()
  const failed = [query, blocks, patients, declined].filter((read) => read.isError)

  // Of a week, its Monday says nothing: today does, when it is there (AC-10)
  const start = layout !== 'week' ? date : week.includes(today) ? today : week[0]
  const newSession = useDrawerLink(`/schedule/new?date=${start}`)
  const block = useDrawerLink(`/schedule/block?date=${start}`)

  const go = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    dismissNotices()
    setParams(next)
  }
  const step = STEPS[layout]
  const actions = (
    <>
      <Link {...newSession} className={cn(buttonStyles(), 'col-span-2 lg:order-last')}>
        Novo atendimento
      </Link>
      <Link {...block} className={buttonStyles({ variant: wide ? 'soft' : 'outline' })}>
        Bloquear horário
      </Link>
    </>
  )
  const settings = (
    <Link to="/schedule/settings" className={buttonStyles({ variant: 'outline' })}>
      {wide ? 'Horários e lembretes' : 'Horários'}
    </Link>
  )
  const filter = <PatientFilter patients={patients} patientId={patientId} onChange={(chosen) => go({ patientId: chosen })} />

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* On the phone the month may stay the same from a day to another: the day below is what is read */}
        <h1 aria-live={layout === 'phone' ? undefined : 'polite'} className="page-title">
          {titleOf(layout, date, today)}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Arrow label={step.back} onClick={() => go({ date: addDays(date, -step.days) })}>
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </Arrow>
          <Button variant="soft" onClick={() => go({ date: null })}>
            Hoje
          </Button>
          <Arrow label={step.forward} onClick={() => go({ date: addDays(date, step.days) })}>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Arrow>
          {wide && actions}
        </div>
      </div>
      <DeclinedReminders />

      {layout === 'phone' ? (
        <>
          <output className="sr-only">{dayLabel(date)}</output>
          <WeekStrip week={week} date={date} today={today} onChoose={(day) => go({ date: day })} />
          <div className="space-y-1.5">{filter}</div>
        </>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          {(['week', 'day'] as const).map((option) => (
            <Button key={option} variant={layout === option ? 'soft' : 'outline'} aria-pressed={layout === option} onClick={() => go({ view: option === 'day' ? 'day' : null, date })}>
              {option === 'week' ? 'Semana' : 'Dia'}
            </Button>
          ))}
          {settings}
          <div className="ml-auto w-72 space-y-1.5">{filter}</div>
        </div>
      )}

      {(query.isPending || blocks.isPending) && <p className="text-sm text-muted">Carregando...</p>}
      {failed.length > 0 && <LoadFailure onRetry={() => failed.forEach((read) => void read.refetch())} />}
      {/* Without the blocks, a blocked day would look free (SPEC-030, AC-22) */}
      {query.data && blocks.data && (
        <>
          {query.data.appointments.length === 0 && (
            <p className="text-base text-muted">{layout === 'week' ? APPOINTMENT_MESSAGES.emptyWeek : APPOINTMENT_MESSAGES.emptyDay}</p>
          )}
          <ScheduleGrid layout={layout} days={days} appointments={query.data.appointments} blocks={blocks.data.blocks} now={now} offersFreeTime={!patientId} />
        </>
      )}
      {layout === 'phone' && (
        <div className="grid grid-cols-2 gap-2">
          {actions}
          {settings}
        </div>
      )}
    </div>
  )
}

function Arrow({ label, onClick, children }: Readonly<{ label: string; onClick: () => void; children: ReactNode }>) {
  return (
    <Button variant="soft" size="icon" aria-label={label} onClick={onClick}>
      {children}
    </Button>
  )
}

/** The days of the week shown, to choose the one below (AC-8). */
function WeekStrip({ week, date, today, onChoose }: Readonly<{ week: string[]; date: string; today: string; onChoose: (day: string) => void }>) {
  return (
    <fieldset aria-label="Dias da semana" className="grid min-w-0 grid-cols-7 gap-1">
      {week.map((day) => (
        <button
          key={day}
          type="button"
          aria-label={day === today ? `${dayLabel(day)}, hoje` : dayLabel(day)}
          aria-current={day === date ? 'date' : undefined}
          onClick={() => onChoose(day)}
          className={cn(
            'flex min-w-0 flex-col items-center rounded-lg py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
            day === date ? 'bg-primary text-white' : 'bg-canvas text-muted',
            day === today && day !== date && 'ring-1 ring-inset ring-primary',
          )}
        >
          <span>{weekdayShort(day)}</span>
          <span className={cn('text-base font-bold', day !== date && 'text-ink')}>{Number(day.slice(8))}</span>
        </button>
      ))}
    </fieldset>
  )
}
