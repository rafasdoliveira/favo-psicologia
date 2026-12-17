import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SUPPORT_MESSAGES } from '@favo/shared'
import type { SupportTicketSummary } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { Paged } from '@/components/Paged'
import { useSupportTicketsQuery } from '@/hooks/queries/useSupportTickets'
import { pageQuery, readPage } from '@/lib/page-param'
import { dateAtTime } from '@/pages/schedule/format'
import { openTicketLink, TicketStatusLabel } from './parts'

const PAGE_SIZE = 20

/** `/support`: her tickets, the one with the most recent message first (SPEC-013). */
export function TicketsPage() {
  const [params, setParams] = useSearchParams()
  const tickets = useSupportTicketsQuery({ page: readPage(params), size: PAGE_SIZE })
  const openPage = useCallback((next: number, replace = false) => setParams(pageQuery(next), { replace }), [setParams])

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-900">Suporte</h1>
        {openTicketLink}
      </div>
      {tickets.isPending && <p className="text-sm text-slate-500">Carregando...</p>}
      {tickets.isError && <LoadFailure onRetry={() => void tickets.refetch()} />}
      {tickets.data?.total === 0 && <p className="text-sm text-slate-500">{SUPPORT_MESSAGES.none}</p>}
      {tickets.data && tickets.data.total > 0 && (
        <Paged list={tickets.data} onPage={openPage}>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
            {tickets.data.tickets.map((ticket) => (
              <li key={ticket.id}>
                <TicketItem ticket={ticket} />
              </li>
            ))}
          </ul>
        </Paged>
      )}
    </div>
  )
}

function TicketItem({ ticket }: Readonly<{ ticket: SupportTicketSummary }>) {
  return (
    <Link to={`/support/${ticket.id}`} className="block space-y-1 px-4 py-3 text-sm hover:bg-slate-50">
      <span className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words font-medium text-slate-900">{ticket.subject}</span>
        <TicketStatusLabel status={ticket.status} />
      </span>
      <span className="block text-xs text-slate-500">Última mensagem em {dateAtTime(ticket.lastMessageAt)}</span>
    </Link>
  )
}
