import type { ReactNode } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { pageBehind } from '@/hooks/useDrawerRoute'
import { behindDrawerAt, DrawerRoutes } from '@/pages/drawers'

/** Pages with their drawers over them, as the dashboard shows them, without its menus. */
export function WithDrawers({ children }: Readonly<{ children: ReactNode }>) {
  const address = useLocation()
  const behind = behindDrawerAt(address.pathname)
  return (
    <>
      <Routes location={behind === null ? address : pageBehind(address, behind)}>
        <Route path="*" element={children} />
      </Routes>
      {behind !== null && <DrawerRoutes />}
    </>
  )
}
