import { useState } from 'react'
import { Brain, CalendarDays, Users, LogOut, LayoutList, MessageCircle, Headphones, FileText, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  Sidebar, SidebarHeader, SidebarContent, SidebarFooter,
  SidebarGroup, SidebarGroupLabel, SidebarGroupContent,
  SidebarMenu, SidebarMenuItem, SidebarMenuButton,
  useSidebar,
} from '@/components/ui/sidebar'
import {
  AlertDialog, AlertDialogTrigger, AlertDialogContent,
  AlertDialogHeader, AlertDialogTitle, AlertDialogDescription,
  AlertDialogFooter, AlertDialogAction, AlertDialogCancel,
} from '@/components/ui/index'
import { useAuth } from '@/contexts/AuthContext'
import { useLeave } from '@/hooks/useUnsavedChanges'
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
      { id: 'todos-atendimentos', label: 'Todos os atendimentos', icon: LayoutList },
      { id: 'admin-pacientes',    label: 'Pacientes',             icon: Users     },
      { id: 'admin-anamneses',    label: 'Anamneses',             icon: FileText  },
      { id: 'usuarios',           label: 'Usuários',              icon: Users },
      { id: 'admin-suporte',      label: 'Suporte',               icon: Headphones },
    ],
  },
]

interface AppSidebarProps {
  aba: string
  onChangeAba: (aba: string) => void
}

export function AppSidebar({ aba, onChangeAba }: Readonly<AppSidebarProps>) {
  const { open } = useSidebar()
  const { user, isAdmin, signOut } = useAuth()
  const leave = useLeave()
  const [signOutFailed, setSignOutFailed] = useState(false)

  const handleSignOut = () => {
    setSignOutFailed(false)
    signOut().catch(() => setSignOutFailed(true))
  }

  const nav = isAdmin ? NAV_ADMIN : NAV_BASE
  const inicialNome = user?.name.charAt(0).toUpperCase() ?? 'U'
  const perfilLabel = isAdmin ? 'Administrador' : 'Psicólogo'

  return (
    <Sidebar className="print:!hidden">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-verde-claro">
            <Brain className="h-4 w-4 text-verde" />
          </div>
          <div
            className={cn(
              'min-w-0 overflow-hidden transition-all duration-300',
              open ? 'w-auto opacity-100' : 'w-0 opacity-0'
            )}
          >
            <p className="text-sm font-semibold text-slate-900 leading-tight whitespace-nowrap">Psycho</p>
            <p className="text-[10px] text-slate-400 leading-tight whitespace-nowrap">Agenda Psicológica</p>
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
          <div className="h-7 w-7 shrink-0 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center">
            <span className="text-xs font-semibold text-slate-500">{inicialNome}</span>
          </div>
          <div
            className={cn(
              'flex-1 min-w-0 overflow-hidden transition-all duration-300',
              open ? 'w-auto opacity-100' : 'w-0 opacity-0'
            )}
          >
            <p className="text-xs font-medium text-slate-700 whitespace-nowrap truncate">{user?.name}</p>
            <p className="text-[10px] text-slate-400 whitespace-nowrap truncate">{perfilLabel}</p>
          </div>
          {open && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  title="Sair"
                  className="ml-auto shrink-0 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Sair da conta</AlertDialogTitle>
                  <AlertDialogDescription>
                    Tem certeza que deseja sair? Você precisará fazer login novamente para acessar o sistema.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel asChild>
                    <button className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors">
                      Cancelar
                    </button>
                  </AlertDialogCancel>
                  <AlertDialogAction asChild>
                    <button
                      onClick={() => leave(handleSignOut)}
                      className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors"
                    >
                      Sair
                    </button>
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
        {signOutFailed && (
          <p role="alert" className="px-3 pb-2 text-xs text-red-600">
            Não foi possível sair. Verifique sua conexão e tente de novo.
          </p>
        )}
      </SidebarFooter>
    </Sidebar>
  )
}
