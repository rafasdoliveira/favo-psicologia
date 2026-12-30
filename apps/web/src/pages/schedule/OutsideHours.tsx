import { isOutsideWorkingHours, isRealDate, SCHEDULE_SETTINGS_MESSAGES, WEEKDAYS, weekdayOf } from '@favo/shared'
import type { WorkingDay } from '@favo/shared'
import { useScheduleSettingsQuery } from '@/hooks/queries/useSchedule'
import type { SessionForm } from './form-parts'

/** Says that a session is outside of the working hours, which does not prevent it (SPEC-030, AC-3 to AC-5). */
export function OutsideHours({ form, dates = [form.date] }: Readonly<{ form: SessionForm; dates?: string[] }>) {
  const settings = useScheduleSettingsQuery()
  const hours = settings.data?.workingHours ?? []
  const text = outsideText(hours, form, dates)
  return (
    <div aria-live="polite" className="empty:hidden">
      {text && <p className="rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning">{text}</p>}
    </div>
  )
}

function outsideText(hours: WorkingDay[], { time, duration }: SessionForm, dates: string[]) {
  const minutes = Number(duration)
  if (time === '' || !(minutes > 0) || !dates.every((date) => isRealDate(date))) return null
  const outside = dates.filter((date) => isOutsideWorkingHours(hours, date, time, minutes))
  if (outside.length === 0) return null
  if (dates.length > 1) return SCHEDULE_SETTINGS_MESSAGES.outsideSeries(outside.length)
  const weekday = weekdayOf(outside[0])
  const day = hours.find((candidate) => candidate.weekday === weekday)
  const label = WEEKDAYS[weekday - 1].label
  return `${SCHEDULE_SETTINGS_MESSAGES.outside} ${label}: ${day ? `das ${day.start} às ${day.end}` : 'não atende'}.`
}
