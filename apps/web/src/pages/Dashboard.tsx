import { useEffect, useLayoutEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { ACCOUNT, BottomMenu, HOME, MORE, placeAt, SideMenu, SUPPORT, usePlaces } from '@/components/AppMenu'
import { ListMemoryProvider } from '@/components/ListMemoryProvider'
import { PageBehind } from '@/components/PageBehind'
import { SignOutFailure, useSignOut } from '@/components/SignOut'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { useAuth } from '@/contexts/AuthContext'
import { useHomeQuery } from '@/hooks/queries/useHome'
import { pageBehind } from '@/hooks/useDrawerRoute'
import { CameByContext } from '@/hooks/useListMemory'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { AccountPage } from '@/pages/account/AccountPage'
import { AdminRoutes } from '@/pages/admin/AdminRoutes'
import { ClinicRoutes } from '@/pages/clinic/ClinicRoutes'
import { behindDrawerAt, DrawerRoutes } from '@/pages/drawers'
import { FinancesRoutes } from '@/pages/finances/FinancesRoutes'
import { HomePage } from '@/pages/home/HomePage'
import { MorePage } from '@/pages/MorePage'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { RoomsRoutes } from '@/pages/rooms/RoomsRoutes'
import { ScheduleRoutes } from '@/pages/schedule/ScheduleRoutes'
import { SupportRoutes } from '@/pages/support/SupportRoutes'

export function Dashboard() {
  return (
    <UnsavedChangesProvider>
      <ListMemoryProvider>
        <DashboardLayout />
      </ListMemoryProvider>
    </UnsavedChangesProvider>
  )
}

/** On the navigation of a page that only gives an address to what is already on the screen. */
function keepsTheScroll(state: unknown) {
  return typeof state === 'object' && state !== null && 'keepsTheScroll' in state
}

function DashboardLayout() {
  const { isAdmin, seesPatients } = useAuth()
  const address = useLocation()
  const behind = behindDrawerAt(address.pathname)
  // A drawer does not take the place of the page: the one behind it stays as it was (SPEC-022)
  const shown = behind === null ? address : pageBehind(address, behind)
  const { pathname } = shown
  const wide = useWideScreen()
  // Only the menu of the computer shows it; the start page asks for its own. What was read stays here when the account stops
  // seeing patients, so it is also left out below
  const home = useHomeQuery({ enabled: wide && seesPatients })
  const signOut = useSignOut()
  const { clear } = signOut
  // The failure talks about the page where she tried: another page does not keep it
  useEffect(() => clear(), [pathname, clear])
  const page = useRef<HTMLElement>(null)
  const cameBy = useNavigationType()
  // Another page opens at its top, where its title is; the back button leaves the scroll as it is, and so does a filter
  useLayoutEffect(() => {
    if (cameBy !== 'POP' && !keepsTheScroll(shown.state) && page.current) page.current.scrollTop = 0
    // Only when the page changes
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the way she came belongs to that same change
  }, [pathname])
  const menu = usePlaces()
  // On the computer the side menu has everything of "Mais" (SPEC-020, AC-13)
  const others = wide ? [SUPPORT, ACCOUNT] : [SUPPORT, ACCOUNT, MORE]
  const current = placeAt(isAdmin ? menu : [...menu, ...others], pathname)?.path
  // Also the screens of another role or of what the account does not do: an admin never stays at a patient's address (SPEC-014,
  // AC-11 and AC-12), nor who only sublets rooms (SPEC-032, AC-21)
  if (!current) return <Navigate to={menu[0].path} replace />

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface lg:flex-row print:block print:h-auto print:overflow-visible print:bg-white">
      {wide && <SideMenu current={current} onSignOut={signOut.confirm} home={seesPatients ? home.data : undefined} />}
      {/* The key keeps the page, with what was typed, when the screen changes width and the menus change place */}
      <main key="page" ref={page} className="relative min-h-0 min-w-0 flex-1 overflow-auto print:overflow-visible">
        {signOut.failed && (
          <div className="sticky top-0 z-10 border-b border-line bg-surface px-5 py-3 lg:px-10 print:hidden">
            <SignOutFailure />
          </div>
        )}
        <div className="px-5 py-6 lg:px-10 lg:py-10 print:!p-0">
          {/* Always with a location, or opening a drawer would build the page again */}
          <CameByContext.Provider value={cameBy}>
            <PageBehind covered={behind !== null} address={pathname + shown.search}>
              <Routes location={shown}>
                <Route path="*" element={<Page current={current} onSignOut={signOut.confirm} />} />
              </Routes>
            </PageBehind>
          </CameByContext.Provider>
        </div>
      </main>
      {!wide && <BottomMenu current={current} onSignOut={signOut.confirm} />}
      {behind !== null && <DrawerRoutes />}
    </div>
  )
}

function Page({ current, onSignOut }: Readonly<{ current: string; onSignOut: () => void }>) {
  const { isAdmin } = useAuth()
  return (
    <>
      {current === HOME.path && <HomePage />}
      {current === '/schedule' && <ScheduleRoutes />}
      {current === '/finances' && <FinancesRoutes />}
      {current === '/patients' && <PatientRoutes />}
      {current === '/rooms' && <RoomsRoutes />}
      {current.startsWith('/clinic') && <ClinicRoutes />}
      {current === SUPPORT.path && <SupportRoutes />}
      {current === ACCOUNT.path && <AccountPage />}
      {current === MORE.path && <MorePage onSignOut={onSignOut} />}
      {isAdmin && <AdminRoutes />}
    </>
  )
}
