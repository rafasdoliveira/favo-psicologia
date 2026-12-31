import { Link } from 'react-router-dom'
import { CLINIC_MESSAGES, formatAmount, seatsText } from '@favo/shared'
import type { Room } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { buttonStyles } from '@/components/ui/index'
import { useRoomsQuery } from '@/hooks/queries/useClinic'
import { Badge, EditLink } from './parts'

/** `/clinic/rooms` (SPEC-033, AC-6 to AC-14). */
export function RoomsPage() {
  const query = useRoomsQuery()
  return (
    <DataTable
      label="Salas"
      columns={COLUMNS}
      items={query.data?.rooms}
      idOf={(room) => room.id}
      query={query}
      empty={query.data?.hasPlace ? CLINIC_MESSAGES.noRooms : <PlaceFirst />}
      action={{ title: 'Ação', of: (room) => <EditLink to={`/clinic/rooms/${room.id}/edit`} name={room.name} /> }}
    />
  )
}

function PlaceFirst() {
  return (
    <div className="space-y-4">
      <p>{CLINIC_MESSAGES.placeFirst}</p>
      <Link to="/clinic/place" className={buttonStyles()}>
        Cadastrar local
      </Link>
    </div>
  )
}

const priceText = (price: string | null) => (price ? formatAmount(price) : '—')

const column = columnsOf<Room>()
const COLUMNS = [
  column.accessor('name', { header: 'Sala', meta: { card: 'title', className: '[overflow-wrap:anywhere]' } }),
  column.accessor((room) => seatsText(room.seats), { id: 'seats', header: 'Lugares', meta: { className: 'whitespace-nowrap' } }),
  column.accessor((room) => priceText(room.hourlyPrice), { id: 'hourly', header: 'Por hora', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor((room) => priceText(room.shiftPrice), { id: 'shift', header: 'Por turno', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor('outOfUse', {
    header: 'Situação',
    meta: { card: 'plain' },
    cell: (cell) => (cell.getValue() ? <Badge outlined>Fora de uso</Badge> : <Badge>Ativa</Badge>),
  }),
]
