import { useState, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FinancesPage } from '@/pages/finances/FinancesPage'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { ScheduleRoutes } from '@/pages/schedule/ScheduleRoutes'
import { Brain, CalendarDays, Users, LayoutList, MessageCircle, Headphones, FileText, Wallet } from 'lucide-react'
import { AdminAtendimentos } from '@/components/AdminAtendimentos'
import { AdminUsuarios } from '@/components/AdminUsuarios'
import { SuportePsicologo } from '@/components/SuportePsicologo'
import { AdminSuporte } from '@/components/AdminSuporte'
import { AdminAnamneses } from '@/components/AdminAnamneses'
import { AdminPacientes } from '@/components/AdminPacientes'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/AppSidebar'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { useAuth } from '@/contexts/AuthContext'
import { useLeave } from '@/hooks/useUnsavedChanges'
import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'

type AbaId = 'agenda' | 'financeiro' | 'pacientes' | 'todos-atendimentos' | 'admin-pacientes' | 'admin-anamneses' | 'usuarios' | 'suporte' | 'admin-suporte'

interface Tab {
  id: AbaId
  label: string
  labelMobile: string
  icon: LucideIcon
  adminOnly?: boolean
  psicologoOnly?: boolean
}

const ALL_TABS: Tab[] = [
  { id: 'agenda',             label: 'Agenda',                labelMobile: 'Agenda',    icon: CalendarDays,  psicologoOnly: true },
  { id: 'financeiro',         label: 'Financeiro',            labelMobile: 'Financeiro', icon: Wallet,       psicologoOnly: true },
  { id: 'pacientes',          label: 'Pacientes',             labelMobile: 'Pacientes', icon: Users,         psicologoOnly: true },
  { id: 'suporte',            label: 'Suporte',               labelMobile: 'Suporte',   icon: MessageCircle, psicologoOnly: true },
  { id: 'todos-atendimentos', label: 'Todos os atendimentos', labelMobile: 'Todos',     icon: LayoutList,    adminOnly: true },
  { id: 'admin-pacientes',    label: 'Pacientes',             labelMobile: 'Pacientes', icon: Users,         adminOnly: true },
  { id: 'admin-anamneses',    label: 'Anamneses',             labelMobile: 'Anamneses', icon: FileText,      adminOnly: true },
  { id: 'usuarios',           label: 'Usuários',              labelMobile: 'Users',     icon: Users,         adminOnly: true },
  { id: 'admin-suporte',      label: 'Suporte',               labelMobile: 'Suporte',   icon: Headphones,    adminOnly: true },
]

const ROUTED_TABS: { id: AbaId; path: string }[] = [
  { id: 'agenda', path: '/schedule' },
  { id: 'pacientes', path: '/patients' },
  { id: 'financeiro', path: '/finances' },
]

function isUnder(pathname: string, path: string) {
  return pathname === path || pathname.startsWith(`${path}/`)
}

export function Dashboard() {
  return (
    <UnsavedChangesProvider>
      <DashboardLayout />
    </UnsavedChangesProvider>
  )
}

function DashboardLayout() {
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState<AbaId>(isAdmin ? 'todos-atendimentos' : 'agenda')
  const location = useLocation()
  const navigate = useNavigate()
  const leave = useLeave()
  // The schedule, the patients and the finances have their own routes (SPEC-004, SPEC-005, SPEC-008); the other tabs are still the prototype's
  const routed = isAdmin ? undefined : ROUTED_TABS.find((route) => isUnder(location.pathname, route.path))
  const aba: AbaId = routed?.id ?? tab
  const setAba = (id: AbaId) => {
    const target = isAdmin ? undefined : ROUTED_TABS.find((route) => route.id === id)
    if (target) return navigate(target.path)
    setTab(id)
    if (routed) navigate('/')
  }
  useEffect(() => {
    if (!isAdmin && tab === 'agenda' && location.pathname === '/') navigate('/schedule', { replace: true })
  }, [isAdmin, tab, location.pathname, navigate])

  const tabs = useMemo(
    () => ALL_TABS.filter(t =>
      (!t.adminOnly     || isAdmin) &&
      (!t.psicologoOnly || !isAdmin)
    ),
    [isAdmin]
  )

  const mobileTabs = tabs.filter(t => t.id !== 'usuarios')

  const pageLabel = tabs.find(t => t.id === aba)?.label ?? ''

  return (
    <SidebarProvider>
      <AppSidebar aba={aba} onChangeAba={(id) => leave(() => setAba(id as AbaId))} />

      <SidebarInset>
        {/* ── Desktop header ── */}
        <header className="hidden md:flex print:!hidden sticky top-0 z-10 h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
          <SidebarTrigger />
          <div className="h-4 w-px bg-slate-200" />
          <span className="text-sm font-medium text-slate-700">{pageLabel}</span>
        </header>

        {/* ── Mobile header ── */}
        <header className="flex md:hidden print:!hidden sticky top-0 z-10 h-14 shrink-0 items-center gap-2.5 border-b border-slate-200 bg-white px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-verde-claro">
            <Brain className="h-4 w-4 text-verde" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 leading-tight">Psycho</p>
            <p className="text-[10px] text-slate-400 leading-tight">Agenda Psicológica</p>
          </div>
          <span className="ml-auto text-xs text-slate-500 font-medium">{pageLabel}</span>
        </header>

        {/* ── Content ── */}
        <div className="flex-1 p-4 md:p-6 pb-24 md:pb-6 print:!p-0">
          {aba === 'agenda' && !isAdmin && <ScheduleRoutes />}
          {aba === 'financeiro' && !isAdmin && <FinancesPage />}
          {aba === 'pacientes' && !isAdmin && <PatientRoutes />}
          {aba === 'suporte'   && !isAdmin && <SuportePsicologo />}
          {aba === 'todos-atendimentos' && isAdmin && <AdminAtendimentos />}
          {aba === 'admin-pacientes' && isAdmin && <AdminPacientes />}
          {aba === 'admin-anamneses' && isAdmin && <AdminAnamneses />}
          {aba === 'usuarios' && isAdmin && <AdminUsuarios />}
          {aba === 'admin-suporte' && isAdmin && <AdminSuporte />}
        </div>

        {/* ── Mobile bottom navigation ── */}
        <nav className="md:hidden print:!hidden fixed bottom-0 inset-x-0 z-20 border-t border-slate-200 bg-white">
          <div className="flex">
            {mobileTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => leave(() => setAba(tab.id))}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium transition-colors',
                  aba === tab.id ? 'text-verde' : 'text-slate-400 hover:text-slate-600'
                )}
              >
                <tab.icon className="h-5 w-5" />
                {tab.labelMobile}
              </button>
            ))}
          </div>
        </nav>
      </SidebarInset>
    </SidebarProvider>
  )
}
