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
          <div className="h-7 w-7 shrink-0 rounded-full bg-subtle border border-line flex items-center justify-center">
            <span className="text-xs font-semibold text-muted">{inicialNome}</span>
          </div>
          <div
            className={cn(
              'flex-1 min-w-0 overflow-hidden transition-all duration-300',
              open ? 'w-auto opacity-100' : 'w-0 opacity-0'
            )}
          >
            <p className="text-xs font-medium text-body whitespace-nowrap truncate">{user?.name}</p>
            <p className="text-xs text-muted whitespace-nowrap truncate">{perfilLabel}</p>
          </div>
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
