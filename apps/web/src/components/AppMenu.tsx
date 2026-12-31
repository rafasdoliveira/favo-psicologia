import { HOME_MESSAGES, saoPauloParts } from '@favo/shared'
import type { Home, HomeNext } from '@favo/shared'
import { BarChart3, Building2, CalendarDays, CircleHelp, CircleUserRound, DoorClosed, Ellipsis, House, Inbox, LogOut, Users, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SignOutButton } from '@/components/SignOut'
import { useAuth } from '@/contexts/AuthContext'
import { FROM_START } from '@/hooks/useListMemory'
import { initials } from '@/lib/initials'
import { cn } from '@/lib/utils'

export interface Place {
  path: string
  label: string
  icon: LucideIcon
  /** Another address that is its place too, besides the ones under `path`. */
  covers?: string
  /** On the phone it is in "Mais", since it does not fit in the menu at the bottom. */
  inMore?: boolean
}

export const HOME: Place = { path: '/home', label: 'Início', icon: House }
const FINANCES: Place = { path: '/finances', label: 'Financeiro', icon: Wallet }
export const SUPPORT: Place = { path: '/support', label: 'Suporte', icon: CircleHelp }
export const ACCOUNT: Place = { path: '/account', label: 'Minha conta', icon: CircleUserRound }
/** On the phone, the page with what does not fit in the menu at the bottom. */
export const MORE: Place = { path: '/more', label: 'Mais', icon: Ellipsis }

/** The rooms of others: who only sublets does not search (SPEC-035, AC-41). */
const ROOMS: Place = { path: '/rooms', label: 'Salas', icon: DoorClosed, inMore: true }
const PSYCHOLOGIST_PLACES: Place[] = [
  HOME,
  { path: '/schedule', label: 'Agenda', icon: CalendarDays },
  { path: '/patients', label: 'Pacientes', icon: Users },
  FINANCES,
  ROOMS,
]
const CLINIC: Place = { path: '/clinic', label: 'Clínica', icon: Building2, inMore: true }
/** The parts of the clinic, straight in the menu of who only sublets. */
const ROOMS_PLACES: Place[] = [
  HOME,
  { path: '/clinic', label: 'Ocupação', icon: CalendarDays },
  { path: '/clinic/rooms', covers: '/clinic/place', label: 'Salas', icon: DoorClosed },
  { path: '/clinic/renters', label: 'Locatários', icon: Users, inMore: true },
  { path: '/clinic/requests', label: 'Pedidos', icon: Inbox },
  { path: '/clinic/payments', label: 'Recebimentos', icon: Wallet, inMore: true },
]
const ADMIN_PLACES: Place[] = [
  { path: '/admin/accounts', label: 'Contas', icon: Users },
  { path: '/admin/tickets', label: 'Chamados', icon: Inbox },
  { path: '/admin/usage', label: 'Uso', icon: BarChart3 },
]

/** The areas of who is signed in, by what the account does (SPEC-032); who signs in starts at the first one. */
export function usePlaces() {
  const { isAdmin, seesPatients, subletsRooms } = useAuth()
  if (isAdmin) return ADMIN_PLACES
  if (!seesPatients) return ROOMS_PLACES
  return subletsRooms ? [...PSYCHOLOGIST_PLACES, CLINIC] : PSYCHOLOGIST_PLACES
}

/** The place an address belongs to: the closest one, since a part of the clinic is under another. */
export function placeAt(places: Place[], pathname: string) {
  const reach = ({ path, covers = path }: Place) => Math.max(...[path, covers].map((address) => (pathname === address || pathname.startsWith(`${address}/`) ? address.length : 0)))
  return places.filter((place) => reach(place) > 0).sort((a, b) => reach(b) - reach(a))[0]
}

/** Who is signed in, as the menus say it: who only sublets rooms is known by the name of the place. */
export function useOwnName() {
  const { user, seesPatients } = useAuth()
  return (seesPatients ? user?.name : (user?.account?.name ?? user?.name)) ?? ''
}

interface MenuProps {
  /** The path of the place that is open. */
  current: string
  onSignOut: () => void
}

// The outline has a gap in the color of the menu, or it would not be seen around the open item, which is white
const ON_BRAND_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-on focus-visible:ring-offset-2 focus-visible:ring-offset-brand'

interface Waiting {
  count: number
  label: string
}

/** What waits for her in each place (SPEC-021, AC-20). */
function waitingIn(place: Place, home: Home | undefined): Waiting | null {
  const waiting = {
    [HOME.path]: home && { count: home.notes.total, label: HOME_MESSAGES.notesInMenu(home.notes.total) },
    [FINANCES.path]: home && { count: home.due.patients, label: HOME_MESSAGES.dueInMenu(home.due.patients) },
  }[place.path]
  return waiting?.count ? waiting : null
}

/** The menu of the computer, always in sight (SPEC-020); `home` is what waits for her, once it is known. */
export function SideMenu({ current, onSignOut, home }: Readonly<MenuProps & { home?: Home }>) {
  const { isAdmin } = useAuth()
  const places = usePlaces()
  const name = useOwnName()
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
          {places.map((place) => (
            <SideItem key={place.path} place={place} current={current} waiting={waitingIn(place, home)} />
          ))}
        </ul>
        {home?.next && current !== HOME.path && <NextSession next={home.next} />}
        <ul className={cn('space-y-1', !(home?.next && current !== HOME.path) && 'mt-auto')}>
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

/** The next session of today, on the pages that do not show it (SPEC-021, AC-21). */
function NextSession({ next }: Readonly<{ next: HomeNext }>) {
  return (
    <section aria-label="Próximo atendimento" className="mt-auto rounded-xl bg-brand-on/10 p-4">
      <p className="text-sm">Próximo, às {saoPauloParts(next.start).time}</p>
      <p className="mt-0.5 truncate text-base font-semibold" title={next.patientName}>
        {next.patientName}
      </p>
      <Link to={`/patients/${next.patientId}`} className={cn('mt-2 inline-block rounded-sm text-sm font-semibold underline underline-offset-4', ON_BRAND_FOCUS)}>
        Abrir ficha
      </Link>
    </section>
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

function SideItem({ place, current, waiting = null }: Readonly<{ place: Place; current: string; waiting?: Waiting | null }>) {
  const isCurrent = place.path === current
  return (
    <li>
      <Link to={place.path} state={FROM_START} aria-current={isCurrent ? 'page' : undefined} className={sideItem(isCurrent, 'px-3 py-2.5')}>
        <place.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        {place.label}
        {waiting && (
          <span className="ml-auto rounded-full bg-scheduled px-2 py-0.5 text-xs font-semibold text-brand tabular-nums">
            <span aria-hidden="true">{waiting.count}</span>
            <span className="sr-only">, {waiting.label}</span>
          </span>
        )}
      </Link>
    </li>
  )
}

const BOTTOM_ITEM =
  'flex w-full flex-col items-center gap-1 px-1 py-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary'

/** The menu of the phone, at the bottom (SPEC-020). */
export function BottomMenu({ current, onSignOut }: Readonly<MenuProps>) {
  const { isAdmin } = useAuth()
  const areas = usePlaces()
  const places = isAdmin ? areas : [...areas.filter((area) => !area.inMore), MORE]
  const marked = places.some(({ path }) => path === current) ? current : MORE.path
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
