import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { RENTAL_MESSAGES } from '@favo/shared'
import type { Renter } from '@favo/shared'
import { CheckField } from '@/components/ui/check-field'
import { buttonStyles } from '@/components/ui/index'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { cn } from '@/lib/utils'

/** Two short fields side by side, also on the phone. */
export const PAIR = 'grid grid-cols-2 items-start gap-3'

/** The questions when leaving with photos that would be lost (SPEC-036). */
export const LEAVE_SENDING = { description: 'As fotos que ainda não foram enviadas serão perdidas.', stay: 'Esperar' }
export const LEAVE_NOT_SENT = { description: 'Há fotos que não foram enviadas.', stay: 'Voltar às fotos' }

/** Its link does not work any more: it has to be sent again. */
export const isInviteOver = ({ inviteUntil }: Pick<Renter, 'inviteUntil'>) => inviteUntil !== null && new Date(inviteUntil) <= new Date()

/** Who comes from the form of the place, whose button had the focus and is gone. */
export const PLACE_SAVED = { placeSaved: true }
const hasSavedPlace = (state: unknown) => typeof state === 'object' && state !== null && 'placeSaved' in state

/** The title of a part of the clinic and what is done in it. */
export function PartHeading({ title, subtitle, live = false, children }: Readonly<{ title: string; subtitle?: string; live?: boolean; children?: ReactNode }>) {
  const { state } = useLocation()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (hasSavedPlace(state)) heading.current?.focus()
  }, [state])
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 ref={heading} tabIndex={-1} aria-live={live ? 'polite' : undefined} className="page-title focus:outline-none">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-base text-muted">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/** What the place or the room has, or how it is shown: checkboxes under a title. */
export function CheckGroup({ title, className, children }: Readonly<{ title: string; className?: string; children: ReactNode }>) {
  const id = useId()
  return (
    <fieldset aria-labelledby={id} className="min-w-0 space-y-3">
      <p id={id} className="text-base font-semibold text-ink">
        {title}
      </p>
      <div className={cn('grid gap-3', className)}>{children}</div>
    </fieldset>
  )
}

interface AmenitiesProps<Value extends string> {
  title: string
  labels: Record<Value, string>
  values: readonly Value[]
  chosen: Value[]
  onChange: (chosen: Value[]) => void
  className?: string
}

export function Amenities<Value extends string>({ title, labels, values, chosen, onChange, className }: Readonly<AmenitiesProps<Value>>) {
  return (
    <CheckGroup title={title} className={className}>
      {values.map((value) => (
        <CheckField
          key={value}
          label={labels[value]}
          checked={chosen.includes(value)}
          // Always in the order of the list, so marking again what was unmarked is no change
          onChange={(checked) => onChange(values.filter((other) => (other === value ? checked : chosen.includes(other))))}
        />
      ))}
    </CheckGroup>
  )
}

/** "Editar" of a row, which opens over the list. */
export function EditLink({ to, name }: Readonly<{ to: string; name: string }>) {
  return (
    <Link {...useDrawerLink(to)} aria-label={`Editar ${name}`} className={buttonStyles({ variant: 'outline', size: 'sm' })}>
      Editar
    </Link>
  )
}

const BADGE = 'whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-medium text-muted'

export function Badge({ outlined = false, children }: Readonly<{ outlined?: boolean; children: ReactNode }>) {
  return <span className={cn(BADGE, outlined ? 'border border-field' : 'bg-subtle')}>{children}</span>
}

/** A room is needed before it can be rented (SPEC-034, AC-6). */
export function NoRooms() {
  return (
    <div className="space-y-4">
      <p className="text-base text-muted">{RENTAL_MESSAGES.noRooms}</p>
      <Link to="/clinic/rooms" className={buttonStyles()}>
        Ver salas
      </Link>
    </div>
  )
}
