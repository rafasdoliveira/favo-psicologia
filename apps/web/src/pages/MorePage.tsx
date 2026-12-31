import { ChevronRight, LogOut } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ACCOUNT, MORE, SUPPORT, useOwnName, usePlaces } from '@/components/AppMenu'
import { SignOutButton } from '@/components/SignOut'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'

const ROW =
  'flex w-full items-center gap-4 rounded-md py-4 text-left text-base font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** On the phone, what does not fit in the menu at the bottom (SPEC-020, AC-11). */
export function MorePage({ onSignOut }: Readonly<{ onSignOut: () => void }>) {
  const { seesPatients } = useAuth()
  const name = useOwnName()
  const others = usePlaces().filter((place) => place.inMore)
  return (
    <div className="space-y-5">
      <h1 className="page-title">{MORE.label}</h1>
      <div className="rounded-xl bg-primary-soft p-4 text-ink">
        <p className="truncate text-lg font-bold">{name}</p>
        {!seesPatients && <p className="text-sm">Só aluga salas</p>}
      </div>
      <ul className="divide-y divide-line border-b border-line">
        {[...others, SUPPORT, ACCOUNT].map((place) => (
          <li key={place.path}>
            <Link to={place.path} className={cn(ROW, 'text-ink hover:text-link')}>
              <place.icon className="h-6 w-6" aria-hidden="true" />
              <span className="flex-1">{place.label}</span>
              <ChevronRight className="h-5 w-5 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
        <li>
          <SignOutButton onConfirm={onSignOut} className={cn(ROW, 'text-danger hover:text-danger-strong')}>
            <LogOut className="h-6 w-6" aria-hidden="true" />
            Sair
          </SignOutButton>
        </li>
      </ul>
    </div>
  )
}
