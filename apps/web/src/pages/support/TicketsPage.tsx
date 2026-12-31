import { SUPPORT_MESSAGES, TICKET_STATUS_LABELS } from '@favo/shared'
import type { SupportTicketSummary } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { useSupportTicketsQuery } from '@/hooks/queries/useSupportTickets'
import { useListPosition } from '@/hooks/useListPosition'
import { positionQuery } from '@/lib/page-param'
import { lastMessage, OpenTicketLink, TicketStatusLabel } from './parts'

/** `/support`: her tickets, the one with the most recent message first (SPEC-013). */
export function TicketsPage() {
  const { position, openPage, openSize } = useListPosition()
  const tickets = useSupportTicketsQuery(position)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Suporte</h1>
        <OpenTicketLink />
      </div>
      <DataTable
        label="Chamados"
        columns={COLUMNS}
        items={tickets.data?.tickets}
        idOf={(ticket) => ticket.id}
        query={tickets}
        linkTo={(ticket) => `/support/${ticket.id}${positionQuery(position)}`}
        linkName={(ticket) => `${ticket.subject}, ${TICKET_STATUS_LABELS[ticket.status]}, ${lastMessage(ticket)}`}
        empty={SUPPORT_MESSAGES.none}
        paging={{ list: tickets.data, position, loading: tickets.isPlaceholderData, onPage: openPage, onSize: openSize }}
      />
    </div>
  )
}

const column = columnsOf<SupportTicketSummary>()
const COLUMNS = [
  column.accessor('subject', { header: 'Assunto', meta: { card: 'title', className: 'min-w-60 [overflow-wrap:anywhere]' } }),
  column.accessor('status', { header: 'Status', meta: { card: 'beside' }, cell: (cell) => <TicketStatusLabel status={cell.getValue()} /> }),
  column.accessor(lastMessage, {
    id: 'lastMessage',
    header: 'Última mensagem',
    meta: { card: 'plain', className: 'whitespace-nowrap' },
  }),
]
