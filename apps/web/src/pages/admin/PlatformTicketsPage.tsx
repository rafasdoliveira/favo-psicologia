import { useSearchParams } from 'react-router-dom'
import { PLATFORM_TICKET_MESSAGES } from '@favo/shared'
import type { PlatformTicketSummary, TicketStatus } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { Button } from '@/components/ui/index'
import { usePlatformTicketsQuery } from '@/hooks/queries/usePlatformTickets'
import { useListPosition } from '@/hooks/useListPosition'
import { lastMessage } from '@/pages/support/parts'
import { listQuery, readStatus } from './ticket-list-query'

const FILTERS: { status: TicketStatus; label: string }[] = [
  { status: 'open', label: 'Abertos' },
  { status: 'answered', label: 'Respondidos' },
  { status: 'closed', label: 'Fechados' },
]

/** `/admin/tickets`: the tickets of every account with one status, the open ones by default (SPEC-015). */
export function PlatformTicketsPage() {
  const [params, setParams] = useSearchParams()
  const status = readStatus(params)
  const { position, openPage, openSize } = useListPosition()
  const tickets = usePlatformTicketsQuery({ status, ...position })

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-ink">Chamados</h1>
      <DataTable
        label="Chamados"
        columns={COLUMNS}
        items={tickets.data?.tickets}
        idOf={(ticket) => ticket.id}
        query={tickets}
        linkTo={(ticket) => `/admin/tickets/${ticket.id}${listQuery(status, position)}`}
        linkName={(ticket) => `${ticket.subject}, ${ticket.openedBy.name}, ${lastMessage(ticket)}`}
        filters={
          <fieldset className="flex min-w-0 flex-wrap gap-1">
            <legend className="sr-only">Status do chamado</legend>
            {FILTERS.map((filter) => (
              <Button
                key={filter.status}
                variant={filter.status === status ? 'default' : 'outline'}
                aria-pressed={filter.status === status}
                onClick={() => setParams(listQuery(filter.status, { ...position, page: 1 }))}
              >
                {filter.label}
              </Button>
            ))}
          </fieldset>
        }
        empty={PLATFORM_TICKET_MESSAGES.none[status]}
        paging={{ list: tickets.data, position, loading: tickets.isPlaceholderData, onPage: openPage, onSize: openSize }}
      />
    </div>
  )
}

const column = columnsOf<PlatformTicketSummary>()
const COLUMNS = [
  column.accessor('subject', { header: 'Assunto', meta: { card: 'title', className: 'min-w-48 [overflow-wrap:anywhere]' } }),
  column.accessor('openedBy', {
    header: 'Aberto por',
    meta: { className: 'min-w-40 [overflow-wrap:anywhere]' },
    cell: (cell) => (
      <>
        <span className="block">{cell.getValue().name}</span>
        <span className="block break-all text-muted">{cell.getValue().email}</span>
      </>
    ),
  }),
  column.accessor(lastMessage, {
    id: 'lastMessage',
    header: 'Última mensagem',
    meta: { card: 'subtitle', className: 'whitespace-nowrap' },
  }),
]
