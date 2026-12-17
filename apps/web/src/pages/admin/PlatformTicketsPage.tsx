import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PLATFORM_TICKET_MESSAGES } from '@favo/shared'
import type { PlatformTicketSummary, TicketStatus } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { Paged } from '@/components/Paged'
import { Button, listStyles, rowLinkStyles } from '@/components/ui/index'
import { usePlatformTicketsQuery } from '@/hooks/queries/usePlatformTickets'
import { readPage } from '@/lib/page-param'
import { cn } from '@/lib/utils'
import { dateAtTime } from '@/pages/schedule/format'
import { listQuery, readStatus } from './ticket-list-query'

const PAGE_SIZE = 20

// The rows use the columns of the list (subgrid), as BilledAppointments; before a computer a row has three lines
const COLUMNS = {
  list: 'lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] lg:gap-x-6',
  row: 'lg:col-span-full lg:grid lg:grid-cols-subgrid',
}

const FILTERS: { status: TicketStatus; label: string }[] = [
  { status: 'open', label: 'Abertos' },
  { status: 'answered', label: 'Respondidos' },
  { status: 'closed', label: 'Fechados' },
]

/** `/admin/tickets`: the tickets of every account with one status, the open ones by default (SPEC-015). */
export function PlatformTicketsPage() {
  const [params, setParams] = useSearchParams()
  const status = readStatus(params)
  const tickets = usePlatformTicketsQuery({ status, page: readPage(params), size: PAGE_SIZE })
  const openPage = useCallback((next: number, replace = false) => setParams(listQuery(status, next), { replace }), [setParams, status])

  const surface = (
    <div className={listStyles}>
      <fieldset className="flex min-w-0 flex-wrap gap-1 p-4">
        <legend className="sr-only">Status do chamado</legend>
        {FILTERS.map((filter) => (
          <Button
            key={filter.status}
            variant={filter.status === status ? 'default' : 'outline'}
            aria-pressed={filter.status === status}
            onClick={() => setParams(listQuery(filter.status, 1))}
          >
            {filter.label}
          </Button>
        ))}
      </fieldset>
      {tickets.isPending && <p className="p-4 text-sm text-muted">Carregando...</p>}
      {tickets.isError && (
        <div className="p-4">
          <LoadFailure onRetry={() => void tickets.refetch()} />
        </div>
      )}
      {tickets.data?.total === 0 && <p className="p-4 text-sm text-muted">{PLATFORM_TICKET_MESSAGES.none[status]}</p>}
      {tickets.data && tickets.data.total > 0 && (
        <div className={COLUMNS.list}>
          {/* Each row is a link that already says all of it, so the titles are only for who sees the columns */}
          <div aria-hidden="true" className={cn(COLUMNS.row, 'hidden bg-canvas px-4 py-2 text-xs font-medium text-muted lg:grid')}>
            <span>Assunto</span>
            <span>Aberto por</span>
            <span>Última mensagem</span>
          </div>
          <ul className={cn(COLUMNS.row, 'divide-y divide-line')}>
            {tickets.data.tickets.map((ticket) => (
              <li key={ticket.id} className={COLUMNS.row}>
                <TicketItem ticket={ticket} search={listQuery(status, tickets.data.page)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-ink">Chamados</h1>
      {/* A page past the end gives place to the last one */}
      {tickets.data && tickets.data.total > 0 ? (
        <Paged list={tickets.data} onPage={openPage}>
          {surface}
        </Paged>
      ) : (
        surface
      )}
    </div>
  )
}

function TicketItem({ ticket, search }: Readonly<{ ticket: PlatformTicketSummary; search: string }>) {
  return (
    <Link to={`/admin/tickets/${ticket.id}${search}`} className={cn(rowLinkStyles, COLUMNS.row, 'grid gap-y-1 text-sm')}>
      <span className="min-w-0 break-words font-medium text-ink">{ticket.subject}</span>
      <span className="flex min-w-0 flex-wrap gap-x-2 text-muted lg:flex-col">
        <span className="break-words">{ticket.openedBy.name}</span>
        <span className="break-all">{ticket.openedBy.email}</span>
      </span>
      <span className="text-xs text-muted lg:text-sm">Última mensagem em {dateAtTime(ticket.lastMessageAt)}</span>
    </Link>
  )
}
