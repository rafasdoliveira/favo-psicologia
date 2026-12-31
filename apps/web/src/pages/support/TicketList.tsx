import { useId, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SUPPORT_MESSAGES, TICKET_STATUS_LABELS, TICKET_STATUSES, todayInSaoPaulo } from '@favo/shared'
import type { SupportTicketListQuery, SupportTicketSummary, TicketStatus } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { Paged } from '@/components/Paged'
import { Button, Input, Label } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { useKeepFocus } from '@/hooks/useKeepFocus'
import { cn } from '@/lib/utils'
import { activityAt, byMonth } from './format'
import { TicketStatusLabel } from './parts'
import type { TicketListQueryResult } from './TicketsLayout'
import { MAX_SEARCH_LENGTH, type useTicketFilters } from './useTicketFilters'

const STATUS_OPTIONS: { value: TicketStatus | ''; label: string }[] = [
  { value: '', label: 'Todas' },
  ...TICKET_STATUSES.map((status) => ({ value: status, label: TICKET_STATUS_LABELS[status] })),
]

interface TicketListProps<Ticket extends SupportTicketSummary> {
  filters: ReturnType<typeof useTicketFilters>
  list: TicketListQueryResult<Ticket>
  search: { placeholder: string; notFoundHint: string }
  /** The one in the conversation. */
  shown: string | undefined
  path: string
}

export function TicketList<Ticket extends SupportTicketSummary>({ filters, list, search, shown, path }: Readonly<TicketListProps<Ticket>>) {
  const id = useId()
  const region = useRef<HTMLElement>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const { query, active } = filters
  const { data } = list
  const nothing = data?.total === 0
  useKeepFocus({ loaded: data !== undefined, failed: list.isError }, region)

  const clear = () => {
    filters.clear()
    // The button leaves the screen: the focus goes to where the next search starts
    searchField.current?.focus()
  }
  const clearButton = (
    <Button variant="ghost" size="sm" className="px-1 text-base text-link" onClick={clear}>
      {clearLabel(query)}
    </Button>
  )

  return (
    <section ref={region} aria-label="Chamados" tabIndex={-1} className="min-w-0 space-y-5 focus:outline-none">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-search`}>Buscar nos chamados</Label>
        <Input
          ref={searchField}
          id={`${id}-search`}
          type="search"
          placeholder={search.placeholder}
          maxLength={MAX_SEARCH_LENGTH}
          autoComplete="off"
          value={filters.typed}
          onChange={(event) => filters.setTyped(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-status`}>Situação</Label>
        <Select id={`${id}-status`} value={query.status ?? ''} options={STATUS_OPTIONS} onChange={(status) => filters.filterBy({ status })} />
      </div>
      {active && (
        <div className={nothing ? 'space-y-2 rounded-xl bg-canvas p-5' : 'flex flex-wrap items-center justify-between gap-x-3'}>
          {/* Always there while there is a filter, so a screen reader hears what was found when it comes */}
          <output className={nothing ? 'block text-lg font-bold text-ink' : 'text-sm text-muted'}>
            {data && !list.isPlaceholderData && (nothing ? SUPPORT_MESSAGES.notFoundAny : SUPPORT_MESSAGES.found(data.total))}
          </output>
          {nothing && <p className="text-base text-body">{search.notFoundHint}</p>}
          {clearButton}
        </div>
      )}
      {list.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {list.isError && !data && <LoadFailure onRetry={() => void list.refetch()} />}
      {nothing && !active && <p className="rounded-xl bg-canvas p-5 text-lg font-bold text-ink">{SUPPORT_MESSAGES.none}</p>}
      {data && data.total > 0 && (
        <Paged list={data} position={query} loading={list.isPlaceholderData} onPage={filters.openPage} onSize={filters.openSize} narrow>
          <Tickets tickets={data.tickets} shown={shown} path={path} />
        </Paged>
      )}
    </section>
  )
}

function clearLabel({ search, status }: SupportTicketListQuery) {
  if (search && status) return 'Limpar filtros'
  return status ? 'Limpar filtro' : 'Limpar busca'
}

function Tickets<Ticket extends SupportTicketSummary>({ tickets, shown, path }: Readonly<{ tickets: Ticket[]; shown: string | undefined; path: string }>) {
  const { search } = useLocation()
  const today = todayInSaoPaulo()
  return (
    <div className="space-y-5">
      {byMonth(tickets).map((group) => (
        // The queue of the platform is by who waits, so a month may come twice
        <div key={group.tickets[0].id} className="space-y-3">
          <h2 className="text-sm font-semibold text-muted">{group.month}</h2>
          <ul className="space-y-3">
            {group.tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  to={`${path}/${ticket.id}${search}`}
                  aria-current={ticket.id === shown ? 'true' : undefined}
                  className={cn(
                    'block space-y-1 rounded-xl border p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    ticket.id === shown ? 'border-primary-soft bg-primary-soft' : 'border-line bg-surface hover:bg-canvas',
                  )}
                >
                  <span className="block text-base font-bold text-ink [overflow-wrap:anywhere]">{ticket.subject}</span>
                  {'accountName' in ticket && <span className="block text-sm text-body [overflow-wrap:anywhere]">{String(ticket.accountName)}</span>}
                  <span className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
                    <span className="tabular-nums">
                      {ticket.code} · {activityAt(ticket.lastActivityAt, today)}
                    </span>
                    <TicketStatusLabel status={ticket.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
