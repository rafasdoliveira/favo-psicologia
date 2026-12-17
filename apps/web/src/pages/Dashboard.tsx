import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AdminRoutes } from '@/pages/admin/AdminRoutes'
import { FinancesPage } from '@/pages/finances/FinancesPage'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { ScheduleRoutes } from '@/pages/schedule/ScheduleRoutes'
import { SupportRoutes } from '@/pages/support/SupportRoutes'
import { Brain, CalendarDays, Users, MessageCircle, Wallet } from 'lucide-react'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/AppSidebar'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { useAuth } from '@/contexts/AuthContext'
import { useLeave } from '@/hooks/useUnsavedChanges'
import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'

interface Tab {
  id: string
  path: string
  label: string
  icon: LucideIcon
}

// Who signs in starts at the first one
const PSYCHOLOGIST_TABS: Tab[] = [
  { id: 'agenda', path: '/schedule', label: 'Agenda', icon: CalendarDays },
  { id: 'financeiro', path: '/finances', label: 'Financeiro', icon: Wallet },
  { id: 'pacientes', path: '/patients', label: 'Pacientes', icon: Users },
  { id: 'suporte', path: '/support', label: 'Suporte', icon: MessageCircle },
]
const ADMIN_TABS: Tab[] = [{ id: 'contas', path: '/admin/accounts', label: 'Contas', icon: Users }]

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
  const location = useLocation()
  const navigate = useNavigate()
  const leave = useLeave()
  const tabs = isAdmin ? ADMIN_TABS : PSYCHOLOGIST_TABS
  const current = tabs.find((tab) => isUnder(location.pathname, tab.path))
  // Also the screens of the other role: an admin never stays at a patient's address (SPEC-014, AC-11 and AC-12)
  if (!current) return <Navigate to={tabs[0].path} replace />

  const open = (id: string) => {
    const target = tabs.find((tab) => tab.id === id)
    if (target) leave(() => navigate(target.path))
  }

  return (
    <SidebarProvider>
      <AppSidebar aba={current.id} onChangeAba={open} />

      <SidebarInset>
        {/* ── Desktop header ── */}
        <header className="hidden md:flex print:!hidden sticky top-0 z-10 h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
          <SidebarTrigger />
          <div className="h-4 w-px bg-slate-200" />
          <span className="text-sm font-medium text-slate-700">{current.label}</span>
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
          <span className="ml-auto text-xs text-slate-500 font-medium">{current.label}</span>
        </header>

        {/* ── Content ── */}
        <div className="flex-1 p-4 md:p-6 pb-24 md:pb-6 print:!p-0">
          {current.id === 'agenda' && <ScheduleRoutes />}
          {current.id === 'financeiro' && <FinancesPage />}
          {current.id === 'pacientes' && <PatientRoutes />}
          {current.id === 'suporte' && <SupportRoutes />}
          {current.id === 'contas' && <AdminRoutes />}
        </div>

        {/* ── Mobile bottom navigation ── */}
        <nav className="md:hidden print:!hidden fixed bottom-0 inset-x-0 z-20 border-t border-slate-200 bg-white">
          <div className="flex">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => open(tab.id)}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium transition-colors',
                  current.id === tab.id ? 'text-verde' : 'text-slate-400 hover:text-slate-600'
                )}
              >
                <tab.icon className="h-5 w-5" />
                {tab.label}
              </button>
            ))}
          </div>
        </nav>
      </SidebarInset>
    </SidebarProvider>
  )
}
