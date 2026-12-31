import { formatAmount, periodText, RENTAL_MESSAGES } from '@favo/shared'
import type { ClinicHome, RentalSummary } from '@favo/shared'
import { Link } from 'react-router-dom'
import { useOwnName } from '@/components/AppMenu'
import { LoadFailure } from '@/components/LoadFailure'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { buttonStyles } from '@/components/ui/index'
import { useClinicHomeQuery } from '@/hooks/queries/useRentals'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { cn } from '@/lib/utils'
import { SituationBadge } from '@/pages/finances/parts'
import { Figure, FIGURES, Greeting } from './parts'

/** Who only sublets rooms, greeted by the name of the place, whole (SPEC-032, AC-10; SPEC-034, AC-32 and AC-33). */
export function RoomsHome() {
  const query = useClinicHomeQuery()
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Greeting name={useOwnName()} withYear />
        <Link {...useDrawerLink('/clinic/rentals/new')} className={buttonStyles()}>
          Locar sala
        </Link>
      </div>
      {query.isError && <LoadFailure onRetry={() => void query.refetch()} />}
      {query.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {query.data && <Today home={query.data} />}
    </div>
  )
}

function Today({ home: { today, rooms, month, due, newRequests } }: Readonly<{ home: ClinicHome }>) {
  return (
    <>
      <dl className={cn(FIGURES, 'xl:grid-cols-4')}>
        <Figure label="Locações hoje" value={today.length.toLocaleString('pt-BR')} detail={RENTAL_MESSAGES.inRooms(rooms)} />
        <Figure label="Recebido no mês" value={formatAmount(month.received)} detail={RENTAL_MESSAGES.count(month.paid)} />
        <Figure label="Pendente" value={formatAmount(due.amount)} detail={RENTAL_MESSAGES.count(due.rentals)} warns={due.rentals > 0} />
        <Figure label="Pedidos novos" value={newRequests.toLocaleString('pt-BR')} detail="esperando resposta" warns={newRequests > 0} to="/clinic/requests" />
      </dl>
      <section aria-labelledby="home-today" className="space-y-3">
        <h2 id="home-today" className="text-lg font-bold text-ink">
          Hoje
        </h2>
        <DataTable
          label="Locações de hoje"
          columns={COLUMNS}
          items={today}
          idOf={(rental) => rental.id}
          query={LOADED}
          empty={RENTAL_MESSAGES.noneToday}
          linkTo={(rental) => `/clinic/rentals/${rental.id}`}
          linkName={(rental) => `${periodText(rental)}, ${rental.renterName}`}
          opensDrawer
        />
      </section>
    </>
  )
}

/** The page itself says what is loading or failed. */
const LOADED = { isPending: false, isError: false, refetch: () => {} }

const column = columnsOf<RentalSummary>()
const COLUMNS = [
  column.accessor(periodText, { id: 'time', header: 'Horário', meta: { card: 'title', className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor('renterName', { header: 'Locatário', meta: { card: 'plain', className: '[overflow-wrap:anywhere]' } }),
  column.accessor('roomName', { header: 'Sala', meta: { card: 'plain', className: '[overflow-wrap:anywhere]' } }),
  column.accessor('situation', { header: 'Situação', meta: { card: 'plain' }, cell: (cell) => <SituationBadge situation={cell.getValue()} /> }),
]
