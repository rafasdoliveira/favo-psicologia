import { useEffect } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AccountPage } from '@/pages/account/AccountPage'
import { AdminRoutes } from '@/pages/admin/AdminRoutes'
import { FinancesPage } from '@/pages/finances/FinancesPage'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { ScheduleRoutes } from '@/pages/schedule/ScheduleRoutes'
import { SupportRoutes } from '@/pages/support/SupportRoutes'
import { BarChart3, Brain, CalendarDays, Inbox, UserRound, Users, MessageCircle, Wallet } from 'lucide-react'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/AppSidebar'
import { SignOutButton, SignOutFailure, useSignOut } from '@/components/SignOut'
import { ListMemoryProvider } from '@/components/ListMemoryProvider'
import { FROM_START } from '@/hooks/useListMemory'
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
/** Reached by her name in the sidebar and by the header of a phone, not by the menu (SPEC-018, AC-4). */
const ACCOUNT: Tab = { id: 'conta', path: '/account', label: 'Minha conta', icon: UserRound }
const ADMIN_TABS: Tab[] = [
  { id: 'contas', path: '/admin/accounts', label: 'Contas', icon: Users },
  { id: 'chamados', path: '/admin/tickets', label: 'Chamados', icon: Inbox },
  { id: 'uso', path: '/admin/usage', label: 'Uso', icon: BarChart3 },
]

function isUnder(pathname: string, path: string) {
  return pathname === path || pathname.startsWith(`${path}/`)
}

export function Dashboard() {
  return (
    <UnsavedChangesProvider>
      <ListMemoryProvider>
        <DashboardLayout />
      </ListMemoryProvider>
    </UnsavedChangesProvider>
  )
}

function DashboardLayout() {
  const { isAdmin } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const leave = useLeave()
  const signOut = useSignOut()
  const { clear } = signOut
  // The failure talks about the page where she tried: another page does not keep it
  useEffect(() => clear(), [location.pathname, clear])
  const tabs = isAdmin ? ADMIN_TABS : PSYCHOLOGIST_TABS
  const places = isAdmin ? tabs : [...tabs, ACCOUNT]
  const current = places.find((tab) => isUnder(location.pathname, tab.path))
  // Also the screens of the other role: an admin never stays at a patient's address (SPEC-014, AC-11 and AC-12)
  if (!current) return <Navigate to={tabs[0].path} replace />

  const open = (id: string) => {
    const target = places.find((tab) => tab.id === id)
    // Already there: navigating would keep the form as it is, after asking to lose it
    if (target === ACCOUNT && current === ACCOUNT) return
    if (target) leave(() => navigate(target.path, { state: FROM_START }))
  }

  return (
    <SidebarProvider>
      <AppSidebar aba={current.id} onChangeAba={open} />

      <SidebarInset>
        {/* ── Desktop header ── */}
        <header className="hidden md:flex print:!hidden sticky top-0 z-10 h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
          <SidebarTrigger />
          <div className="h-4 w-px bg-line" />
          <span className="text-sm font-medium text-body">{current.label}</span>
        </header>

        {/* ── Mobile header ── */}
        {/* Sticky with the failure of a sign-out, which is seen wherever the page was scrolled to */}
        <div className="md:hidden print:!hidden sticky top-0 z-10">
          <header className="flex print:!hidden h-14 shrink-0 items-center gap-2.5 border-b border-line bg-surface px-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/25">
              <Brain className="h-4 w-4 text-primary-strong" />
            </div>
            <div>
              <p className="text-sm font-semibold text-ink leading-tight">Favo</p>
              <p className="text-xs text-muted leading-tight">Agenda Psicológica</p>
            </div>
            <span className="ml-auto text-xs text-muted font-medium">{current.label}</span>
            {!isAdmin && (
              <button
                type="button"
                title={ACCOUNT.label}
                aria-label={ACCOUNT.label}
                aria-current={current.id === ACCOUNT.id ? 'page' : undefined}
                onClick={() => open(ACCOUNT.id)}
                className="rounded-md p-2 text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary aria-[current=page]:text-primary"
              >
                <ACCOUNT.icon className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {/* The sidebar, with its "Sair", is hidden on a phone (#83); the padding makes a target of 32 px */}
            <SignOutButton onConfirm={signOut.confirm} className="-mr-2 p-2" />
          </header>
          {signOut.failed && (
            <div className="border-b border-line bg-surface px-4 py-2">
              <SignOutFailure />
            </div>
          )}
        </div>

        {/* ── Content ── */}
        <div className="flex-1 p-4 md:p-6 pb-24 md:pb-6 print:!p-0">
          {current.id === 'agenda' && <ScheduleRoutes />}
          {current.id === 'financeiro' && <FinancesPage />}
          {current.id === 'pacientes' && <PatientRoutes />}
          {current.id === 'suporte' && <SupportRoutes />}
          {current.id === ACCOUNT.id && <AccountPage />}
          {isAdmin && <AdminRoutes />}
        </div>

        {/* ── Mobile bottom navigation ── */}
        <nav className="md:hidden print:!hidden fixed bottom-0 inset-x-0 z-20 border-t border-line bg-surface">
          <div className="flex">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => open(tab.id)}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium transition-colors',
                  current.id === tab.id ? 'text-primary' : 'text-muted hover:text-ink'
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
