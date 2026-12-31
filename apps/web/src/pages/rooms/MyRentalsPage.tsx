import { Link } from 'react-router-dom'
import { periodText, requestedText, ROOM_MESSAGES, roomName } from '@favo/shared'
import type { MyRental, MyRequest } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { buttonStyles } from '@/components/ui/index'
import { useMyRentalsQuery } from '@/hooks/queries/useRooms'
import { useListPosition } from '@/hooks/useListPosition'
import { Badge } from '@/pages/clinic/parts'
import { SituationBadge } from '@/pages/finances/parts'
import { feeText, shortDay } from '@/pages/schedule/format'
import { ROOMS } from './search'

/** `/rooms/rentals`: what she rents, in any clinic (SPEC-035, AC-32 to AC-36). */
export function MyRentalsPage() {
  const { position, openPage, openSize } = useListPosition()
  const query = useMyRentalsQuery(position)
  const requests = query.data?.requests ?? []
  return (
    <div className="space-y-5 lg:space-y-6">
      {requests.length > 0 && (
        <ul className="space-y-3">
          {requests.map((request) => (
            <li key={request.id}>
              <Request request={request} />
            </li>
          ))}
        </ul>
      )}
      <DataTable
        label="Minhas locações"
        columns={COLUMNS}
        items={query.data?.rentals}
        idOf={(rental) => rental.id}
        query={query}
        empty={
          <div className="space-y-4">
            <p>{ROOM_MESSAGES.noRentals}</p>
            {requests.length === 0 && (
              <Link to={ROOMS} className={buttonStyles()}>
                Procurar sala
              </Link>
            )}
          </div>
        }
        paging={{ list: query.data, position, loading: query.isPlaceholderData, onPage: openPage, onSize: openSize }}
      />
      <section aria-label="O que a clínica vê" className="rounded-xl bg-canvas p-4 lg:p-5">
        <h2 className="text-lg font-bold text-ink">O que a clínica vê</h2>
        <p className="mt-1 text-base text-body">Só estes horários e pagamentos. Seus pacientes, sua agenda e seus prontuários ficam só com você.</p>
      </section>
    </div>
  )
}

function Request({ request }: Readonly<{ request: MyRequest }>) {
  const waiting = request.status === 'waiting'
  return (
    <div className={waiting ? 'rounded-xl bg-primary-soft p-4 lg:p-5' : 'rounded-xl bg-canvas p-4 lg:p-5'}>
      <h2 className="text-lg font-bold text-ink">{waiting ? 'Pedido esperando resposta' : 'Pedido recusado'}</h2>
      <p className="mt-1 text-base text-body [overflow-wrap:anywhere]">
        {roomName({ name: request.roomName, placeName: request.placeName })}. {requestedText(request)}.
      </p>
    </div>
  )
}

function Situation({ rental: { status, situation } }: Readonly<{ rental: MyRental }>) {
  if (status === 'cancelled') return <Badge>Cancelada</Badge>
  return situation ? <SituationBadge situation={situation} /> : <Badge>Sem cobrança</Badge>
}

const column = columnsOf<MyRental>()
const COLUMNS = [
  column.accessor((rental) => `${shortDay(rental.start)}, ${periodText(rental)}`, { id: 'when', header: 'Quando', meta: { card: 'title', className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor('placeName', { header: 'Clínica', meta: { card: 'plain', className: '[overflow-wrap:anywhere]' } }),
  column.accessor('roomName', { header: 'Sala', meta: { card: 'plain', className: '[overflow-wrap:anywhere]' } }),
  column.display({ id: 'situation', header: 'Situação', meta: { card: 'plain' }, cell: (cell) => <Situation rental={cell.row.original} /> }),
  column.accessor(({ amount }) => feeText(amount), { id: 'amount', header: 'Valor', meta: { align: 'right', card: 'plain', className: 'whitespace-nowrap' } }),
]
