import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { REMINDER_MESSAGES } from '@favo/shared'
import type { DeclinedReminder } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { useMarkDeclinedSeen } from '@/hooks/mutations/useScheduleMutations'
import { useDeclinedRemindersQuery } from '@/hooks/queries/useSchedule'
import { failureOf } from '@/pages/account/failure'
import { shortDay } from './format'

/** The others show as she marks these: many of them would push the schedule out of sight. */
const LISTED = 5

const textOf = ({ patientName, byGuardian, start }: DeclinedReminder) => REMINDER_MESSAGES.declined({ patientName, byGuardian, day: shortDay(start) })

/** Who answered a reminder saying that they are not coming, until she marks each one as seen (SPEC-031, AC-17). */
export function DeclinedReminders() {
  const { data } = useDeclinedRemindersQuery()
  const markSeen = useMarkDeclinedSeen()
  const titleId = useId()
  const title = useRef<HTMLHeadingElement>(null)
  // The button leaves with its line: the focus goes to the title of the list or, with the last one, of the page
  const [marked, setMarked] = useState(0)
  useEffect(() => {
    if (marked === 0) return
    const target = title.current ?? document.querySelector<HTMLElement>('h1')
    if (!target) return
    target.tabIndex = -1
    target.focus()
  }, [marked])

  // A failure to load is said by the page, with the ones of its other reads
  const reminders = data?.reminders ?? []
  if (reminders.length === 0) return null
  return (
    <section aria-labelledby={titleId} className="space-y-2 rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
      <h2 id={titleId} ref={title} className="font-semibold focus:outline-none">
        Não vão comparecer
      </h2>
      <ul className="space-y-1">
        {reminders.slice(0, LISTED).map((reminder) => (
          <li key={reminder.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <Link to={`/schedule/${reminder.appointmentId}`} className="min-w-0 break-words font-medium underline">
              {textOf(reminder)}
            </Link>
            <Button
              variant="outline"
              size="sm"
              aria-label={`Já vi: ${textOf(reminder)}`}
              disabled={markSeen.isPending}
              onClick={() => markSeen.mutate([reminder.id], { onSuccess: () => setMarked((count) => count + 1) })}
            >
              Já vi
            </Button>
          </li>
        ))}
      </ul>
      {reminders.length > LISTED && <p>E mais {reminders.length - LISTED}.</p>}
      {markSeen.isError && <FormAlert>{failureOf(markSeen.error).message}</FormAlert>}
    </section>
  )
}
