import { Outlet, Route, Routes } from 'react-router-dom'
import { LinkTabs } from '@/components/LinkTabs'
import { MyRentalsPage } from './MyRentalsPage'
import { RoomPage } from './RoomPage'
import { RoomSearchPage } from './RoomSearchPage'
import { MY_RENTALS, ROOMS } from './search'

const TABS = [
  { label: 'Procurar', to: ROOMS },
  { label: 'Minhas locações', to: MY_RENTALS },
]

/** A room of another professional, to find and to follow (SPEC-035), inside the app's layout. */
export function RoomsRoutes() {
  return (
    <Routes>
      <Route element={<RoomsLayout />}>
        <Route path="rooms" element={<RoomSearchPage />} />
        <Route path="rooms/rentals" element={<MyRentalsPage />} />
      </Route>
      <Route path="rooms/:id" element={<RoomPage />} />
    </Routes>
  )
}

function RoomsLayout() {
  return (
    <div className="space-y-5 lg:space-y-6">
      <h1 className="page-title">Salas</h1>
      <LinkTabs label="Partes das salas" tabs={TABS} />
      <Outlet />
    </div>
  )
}
