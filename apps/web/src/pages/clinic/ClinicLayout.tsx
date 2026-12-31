import type { ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { LinkTabs } from '@/components/LinkTabs'
import { buttonStyles } from '@/components/ui/index'
import { useAuth } from '@/contexts/AuthContext'
import { useRoomsQuery } from '@/hooks/queries/useClinic'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { OccupationHeading } from './OccupationPage'
import { PartHeading } from './parts'
import { PaymentsHeading } from './PaymentsPage'

const PARTS: { to: string; label: string; heading: ReactNode }[] = [
  { to: '/clinic', label: 'Ocupação', heading: <OccupationHeading /> },
  { to: '/clinic/rooms', label: 'Salas', heading: <RoomsHeading /> },
  { to: '/clinic/renters', label: 'Locatários', heading: <RentersHeading /> },
  { to: '/clinic/requests', label: 'Pedidos', heading: <PartHeading title="Pedidos" subtitle="Psicólogos que querem alugar uma sala sua." /> },
  { to: '/clinic/payments', label: 'Recebimentos', heading: <PaymentsHeading /> },
]

/** The parts of the clinic: tabs for who also sees patients; who only sublets has them in the menu (SPEC-033, AC-21). */
export function ClinicLayout() {
  const { seesPatients } = useAuth()
  const { pathname } = useLocation()
  return (
    <div className="space-y-5 lg:space-y-6">
      {PARTS.find(({ to }) => to === pathname)?.heading}
      {seesPatients && <LinkTabs label="Partes da clínica" tabs={PARTS} />}
      <Outlet />
    </div>
  )
}

function RoomsHeading() {
  const rooms = useRoomsQuery()
  const newRoom = useDrawerLink('/clinic/rooms/new')
  return (
    <PartHeading title="Salas">
      {/* Without a place, the page itself leads to it (AC-6) */}
      {rooms.data?.hasPlace && (
        <>
          <Link to="/clinic/place" className={buttonStyles({ variant: 'outline' })}>
            Dados do local
          </Link>
          <Link {...newRoom} className={buttonStyles()}>
            Nova sala
          </Link>
        </>
      )}
    </PartHeading>
  )
}

function RentersHeading() {
  return (
    <PartHeading title="Locatários">
      <Link {...useDrawerLink('/clinic/renters/new')} className={buttonStyles()}>
        Novo locatário
      </Link>
    </PartHeading>
  )
}
