import type { ReactNode } from 'react'
import { BarChart3, Brain, CalendarDays, Inbox, Users, MessageCircle, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  Sidebar, SidebarHeader, SidebarContent, SidebarFooter,
  SidebarGroup, SidebarGroupLabel, SidebarGroupContent,
  SidebarMenu, SidebarMenuItem, SidebarMenuButton,
  useSidebar,
} from '@/components/ui/sidebar'
import { SignOutButton, SignOutFailure, useSignOut } from '@/components/SignOut'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'

interface NavItem {
  id: string
  label: string
  icon: LucideIcon
}

interface NavGroup {
  group: string
  defaultOpen: boolean
  items: NavItem[]
}

const NAV_BASE: NavGroup[] = [
  {
    group: 'Agenda',
    defaultOpen: true,
    items: [
      { id: 'agenda', label: 'Agenda', icon: CalendarDays },
      { id: 'financeiro', label: 'Financeiro', icon: Wallet },
    ],
  },
  {
    group: 'Pacientes',
    defaultOpen: true,
    items: [
      { id: 'pacientes', label: 'Pacientes', icon: Users },
    ],
  },
  {
    group: 'Ajuda',
    defaultOpen: true,
    items: [
      { id: 'suporte', label: 'Suporte', icon: MessageCircle },
    ],
  },
]

const NAV_ADMIN: NavGroup[] = [
  {
    group: 'Gestão',
    defaultOpen: true,
    items: [
      { id: 'contas', label: 'Contas', icon: Users },
      { id: 'chamados', label: 'Chamados', icon: Inbox },
      { id: 'uso', label: 'Uso', icon: BarChart3 },
    ],
  },
]

interface AppSidebarProps {
  aba: string
  onChangeAba: (aba: string) => void
}

export function AppSidebar({ aba, onChangeAba }: Readonly<AppSidebarProps>) {
  const { open } = useSidebar()
  const { user, isAdmin } = useAuth()
  const signOut = useSignOut()

  const nav = isAdmin ? NAV_ADMIN : NAV_BASE
  const inicialNome = user?.name.charAt(0).toUpperCase() ?? 'U'
  const perfilLabel = isAdmin ? 'Administrador' : 'Psicólogo'

  return (
    <Sidebar className="print:!hidden">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/25">
            <Brain className="h-4 w-4 text-primary-strong" />
          </div>
          <div
            className={cn(
              'min-w-0 overflow-hidden transition-all duration-300',
              open ? 'w-auto opacity-100' : 'w-0 opacity-0'
            )}
          >
            <p className="text-sm font-semibold text-ink leading-tight whitespace-nowrap">Favo</p>
            <p className="text-xs text-muted leading-tight whitespace-nowrap">Agenda Psicológica</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {nav.map((group) => (
          <SidebarGroup key={group.group} defaultOpen={group.defaultOpen}>
            <SidebarGroupLabel>{group.group}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      isActive={aba === item.id}
                      icon={item.icon}
                      onClick={() => onChangeAba(item.id)}
                    >
                      {item.label}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <div className={cn('flex items-center gap-2 px-1', !open && 'justify-center')}>
          <Person onOpen={isAdmin ? undefined : () => onChangeAba('conta')} current={aba === 'conta'} wide={open} label={`${user?.name}, ${perfilLabel}: minha conta`}>
            <span className="h-7 w-7 shrink-0 rounded-full bg-subtle border border-line flex items-center justify-center text-xs font-semibold text-muted">
              {inicialNome}
            </span>
            {open && (
              <span className="flex-1 min-w-0 text-xs">
                <span className="block font-medium text-body truncate">{user?.name}</span>
                <span className="block text-muted truncate">{perfilLabel}</span>
              </span>
            )}
          </Person>
          {open && <SignOutButton onConfirm={signOut.confirm} className="ml-auto" />}
        </div>
        {signOut.failed && (
          <div className="px-3 pb-2">
            <SignOutFailure compact />
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  )
}

interface PersonProps {
  /** Opens her account; a platform admin has none to open (SPEC-018, AC-4). */
  onOpen?: () => void
  current: boolean
  /** Open sidebar: with the name beside the initial. */
  wide: boolean
  label: string
  children: ReactNode
}

function Person({ onOpen, current, wide, label, children }: Readonly<PersonProps>) {
  if (!onOpen) return <>{children}</>
  return (
    <button
      type="button"
      title="Minha conta"
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      onClick={onOpen}
      className={cn(
        'flex items-center gap-2 text-left transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        wide ? 'min-w-0 rounded-md p-1 aria-[current=page]:bg-primary-soft' : 'shrink-0 rounded-full aria-[current=page]:ring-2 aria-[current=page]:ring-primary',
      )}
    >
      {children}
    </button>
  )
}
