import { Link } from 'react-router-dom'
import { formatDateBr, REQUEST_STATUS_LABELS, requestedText, ROOM_MESSAGES, saoPauloParts } from '@favo/shared'
import type { ReceivedRequest, RoomRequestStatus } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { buttonStyles } from '@/components/ui/index'
import { useRequestsQuery } from '@/hooks/queries/useRooms'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { useFocusWhenGone } from '@/hooks/useFocusWhenGone'
import { useListPosition } from '@/hooks/useListPosition'
import { cn } from '@/lib/utils'

/** `/clinic/requests`: who wants to rent a room (SPEC-035, AC-18). */
export function RequestsPage() {
  const { position, openPage, openSize } = useListPosition()
  const query = useRequestsQuery(position)
  return (
    <DataTable
      label="Pedidos"
      columns={COLUMNS}
      items={query.data?.requests}
      idOf={(request) => request.id}
      query={query}
      empty={ROOM_MESSAGES.noRequests}
      action={{ title: 'Ação', of: (request) => request.status === 'waiting' && <AcceptLink request={request} /> }}
      paging={{ list: query.data, position, loading: query.isPlaceholderData, onPage: openPage, onSize: openSize }}
    />
  )
}

function AcceptLink({ request: { id, name } }: Readonly<{ request: ReceivedRequest }>) {
  return (
    <Link {...useDrawerLink(`/clinic/requests/${id}`)} ref={useFocusWhenGone<HTMLAnchorElement>()} aria-label={`Aceitar o pedido de ${name}`} className={buttonStyles({ variant: 'soft', size: 'sm' })}>
      Aceitar
    </Link>
  )
}

const STYLES: Record<RoomRequestStatus, string> = {
  waiting: 'bg-warning-soft text-warning',
  accepted: 'bg-scheduled text-ink',
  declined: 'border border-field text-muted',
}

const column = columnsOf<ReceivedRequest>()
const COLUMNS = [
  column.accessor('name', { header: 'Quem pede', meta: { card: 'title', className: '[overflow-wrap:anywhere]' } }),
  column.accessor('crp', { header: 'CRP', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor('roomName', { header: 'Sala', meta: { className: '[overflow-wrap:anywhere]' } }),
  column.accessor(requestedText, { id: 'when', header: 'O que procura' }),
  column.accessor(({ receivedAt }) => formatDateBr(saoPauloParts(receivedAt).date), { id: 'received', header: 'Recebido', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor('status', {
    header: 'Situação',
    meta: { card: 'plain' },
    cell: (cell) => <span className={cn('whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-medium', STYLES[cell.getValue()])}>{REQUEST_STATUS_LABELS[cell.getValue()]}</span>,
  }),
]
