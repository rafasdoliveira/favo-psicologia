import { useEffect, useRef, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { LinkTabs } from '@/components/LinkTabs'
import { buttonStyles } from '@/components/ui/index'
import { useAuth } from '@/contexts/AuthContext'
import { useRoomsQuery } from '@/hooks/queries/useClinic'
import { useDrawerLink } from '@/hooks/useDrawerRoute'

const PARTS: { to: string; label: string; actions: ReactNode }[] = [
  { to: '/clinic/rooms', label: 'Salas', actions: <RoomActions /> },
  { to: '/clinic/renters', label: 'Locatários', actions: <NewRenter /> },
]

/** Who comes from the form of the place, whose button had the focus and is gone. */
export const PLACE_SAVED = { placeSaved: true }
const hasSavedPlace = (state: unknown) => typeof state === 'object' && state !== null && 'placeSaved' in state

/** The parts of the clinic: tabs for who also sees patients; who only sublets has them in the menu (SPEC-033, AC-21). */
export function ClinicLayout() {
  const { seesPatients } = useAuth()
  const { pathname, state } = useLocation()
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (hasSavedPlace(state)) title.current?.focus()
  }, [state])
  const part = PARTS.find(({ to }) => to === pathname)
  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 ref={title} tabIndex={-1} className="page-title focus:outline-none">{part?.label}</h1>
        <div className="flex flex-wrap gap-2">{part?.actions}</div>
      </div>
      {seesPatients && <LinkTabs label="Partes da clínica" tabs={PARTS} />}
      <Outlet />
    </div>
  )
}

function RoomActions() {
  const rooms = useRoomsQuery()
  const newRoom = useDrawerLink('/clinic/rooms/new')
  // Without a place, the page itself leads to it (AC-6)
  if (!rooms.data?.hasPlace) return null
  return (
    <>
      <Link to="/clinic/place" className={buttonStyles({ variant: 'outline' })}>
        Dados do local
      </Link>
      <Link {...newRoom} className={buttonStyles()}>
        Nova sala
      </Link>
    </>
  )
}

function NewRenter() {
  return (
    <Link {...useDrawerLink('/clinic/renters/new')} className={buttonStyles()}>
      Novo locatário
    </Link>
  )
}
