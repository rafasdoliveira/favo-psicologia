import { BarChart3, CalendarDays, CircleHelp, CircleUserRound, Ellipsis, Inbox, LogOut, Users, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SignOutButton } from '@/components/SignOut'
import { useAuth } from '@/contexts/AuthContext'
import { FROM_START } from '@/hooks/useListMemory'
import { cn } from '@/lib/utils'

export interface Place {
  path: string
  label: string
  icon: LucideIcon
}

export const SUPPORT: Place = { path: '/support', label: 'Suporte', icon: CircleHelp }
export const ACCOUNT: Place = { path: '/account', label: 'Minha conta', icon: CircleUserRound }
/** On the phone, the page with what does not fit in the menu at the bottom. */
export const MORE: Place = { path: '/more', label: 'Mais', icon: Ellipsis }

// Who signs in starts at the first one
export const PSYCHOLOGIST_PLACES: Place[] = [
  { path: '/schedule', label: 'Agenda', icon: CalendarDays },
  { path: '/patients', label: 'Pacientes', icon: Users },
  { path: '/finances', label: 'Financeiro', icon: Wallet },
]
export const ADMIN_PLACES: Place[] = [
  { path: '/admin/accounts', label: 'Contas', icon: Users },
  { path: '/admin/tickets', label: 'Chamados', icon: Inbox },
  { path: '/admin/usage', label: 'Uso', icon: BarChart3 },
]

interface MenuProps {
  /** The path of the place that is open. */
  current: string
  onSignOut: () => void
}

// The outline has a gap in the color of the menu, or it would not be seen around the open item, which is white
const ON_BRAND_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-on focus-visible:ring-offset-2 focus-visible:ring-offset-brand'

function initials(name: string) {
  const words = name.trim().split(/\s+/)
  return (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase()
}

/** The menu of the computer, always in sight (SPEC-020). */
export function SideMenu({ current, onSignOut }: Readonly<MenuProps>) {
  const { user, isAdmin } = useAuth()
  const name = user?.name ?? ''
  const person = (
    <>
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-scheduled text-xs font-semibold text-brand">
        {initials(name)}
      </span>
      <span className="min-w-0 truncate">{name}</span>
    </>
  )
  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col bg-brand px-4 py-6 text-brand-on print:!hidden">
      <p className="px-3 text-2xl font-bold tracking-[-0.02em]">
        Favo{isAdmin && <span className="ml-2 text-sm font-medium tracking-normal">Plataforma</span>}
      </p>
      <nav aria-label="Menu" className="mt-6 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-1">
        <ul className="space-y-1">
          {(isAdmin ? ADMIN_PLACES : PSYCHOLOGIST_PLACES).map((place) => (
            <SideItem key={place.path} place={place} current={current} />
          ))}
        </ul>
        <ul className="mt-auto space-y-1">
          {!isAdmin && <SideItem place={SUPPORT} current={current} />}
          <li className="flex items-center gap-1">
            {isAdmin ? (
              <span className="flex min-w-0 flex-1 items-center gap-3 px-2 py-1.5">{person}</span>
            ) : (
              <Link
                to={ACCOUNT.path}
                state={FROM_START}
                title={name}
                aria-label={`${name}: minha conta`}
                aria-current={current === ACCOUNT.path ? 'page' : undefined}
                className={sideItem(current === ACCOUNT.path, 'min-w-0 flex-1 px-2 py-1.5')}
              >
                {person}
              </Link>
            )}
            <SignOutButton onConfirm={onSignOut} className={cn('shrink-0 rounded-lg p-3 transition-colors hover:bg-brand-on/10', ON_BRAND_FOCUS)} />
          </li>
        </ul>
      </nav>
    </aside>
  )
}

function sideItem(isCurrent: boolean, className: string) {
  return cn(
    'flex items-center gap-3 rounded-lg text-base transition-colors',
    isCurrent ? 'bg-surface font-semibold text-brand' : 'hover:bg-brand-on/10',
    ON_BRAND_FOCUS,
    className,
  )
}

function SideItem({ place, current }: Readonly<{ place: Place; current: string }>) {
  const isCurrent = place.path === current
  return (
    <li>
      <Link to={place.path} state={FROM_START} aria-current={isCurrent ? 'page' : undefined} className={sideItem(isCurrent, 'px-3 py-2.5')}>
        <place.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        {place.label}
      </Link>
    </li>
  )
}

const BOTTOM_ITEM =
  'flex w-full flex-col items-center gap-1 px-1 py-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary'

/** The menu of the phone, at the bottom (SPEC-020). */
export function BottomMenu({ current, onSignOut }: Readonly<MenuProps>) {
  const { isAdmin } = useAuth()
  const places = isAdmin ? ADMIN_PLACES : [...PSYCHOLOGIST_PLACES, MORE]
  const marked = isAdmin || current !== SUPPORT.path && current !== ACCOUNT.path ? current : MORE.path
  return (
    <nav aria-label="Menu" className="shrink-0 border-t border-line bg-surface print:!hidden">
      <ul className="flex">
        {places.map((place) => (
          <li key={place.path} className="min-w-0 flex-1">
            <Link
              to={place.path}
              state={FROM_START}
              aria-current={marked === place.path ? 'page' : undefined}
              className={cn(BOTTOM_ITEM, marked === place.path ? 'font-semibold text-primary' : 'text-muted hover:text-ink')}
            >
              <place.icon className="h-6 w-6" aria-hidden="true" />
              {place.label}
            </Link>
          </li>
        ))}
        {isAdmin && (
          <li className="min-w-0 flex-1">
            <SignOutButton onConfirm={onSignOut} className={cn(BOTTOM_ITEM, 'text-muted hover:text-ink')}>
              <LogOut className="h-6 w-6" aria-hidden="true" />
              Sair
            </SignOutButton>
          </li>
        )}
      </ul>
    </nav>
  )
}
