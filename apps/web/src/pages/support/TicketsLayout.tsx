import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { SupportTicketList, SupportTicketListQuery, SupportTicketSummary } from '@favo/shared'
import { BackLink } from '@/components/BackLink'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { giveFocusBack } from '@/lib/give-focus-back'
import { TicketList } from './TicketList'
import { useTicketFilters } from './useTicketFilters'

export interface TicketListQueryResult<Ticket extends SupportTicketSummary> {
  data: (Omit<SupportTicketList, 'tickets'> & { tickets: Ticket[] }) | undefined
  isPending: boolean
  isError: boolean
  isPlaceholderData: boolean
  refetch: () => unknown
}

export interface ConversationProps {
  id: string
  /** Its page: the list, as it is now. */
  listPath: string
  /** She chose it here, instead of opening its address. */
  takesFocus: boolean
  onWriting: () => void
}

interface TicketsLayoutProps<Ticket extends SupportTicketSummary> {
  title: string
  about?: string
  /** To open a ticket, for who can. */
  action?: ReactNode
  /** Of the list; each ticket is under it. */
  path: string
  useList: (query: SupportTicketListQuery, enabled: boolean) => TicketListQueryResult<Ticket>
  search: { placeholder: string; notFoundHint: string }
  /** In place of the conversation, when nothing was found. */
  notFound?: ReactNode
  /** In place of everything, while there is no ticket. */
  none: ReactNode
  conversation: (props: ConversationProps) => ReactNode
}

/**
 * The tickets and the one being read, side by side; on the phone, one or the other (SPEC-024, AC-6 and AC-7). The same page
 * for both addresses, so choosing a ticket does not load the list again.
 */
export function TicketsLayout<Ticket extends SupportTicketSummary>(props: Readonly<TicketsLayoutProps<Ticket>>) {
  const { title, about, action, path, useList, search, notFound, none, conversation } = props
  const { id } = useParams()
  const { search: address } = useLocation()
  const navigate = useNavigate()
  const wide = useWideScreen()
  const filters = useTicketFilters()
  const showsList = wide || !id
  const list = useList(filters.query, showsList)

  // Without one in the address, the first of the list, which stays when the list is loaded again in another order
  const listed = JSON.stringify(filters.query)
  const [first, setFirst] = useState<{ listed: string; id: string } | null>(null)
  const firstId = list.isPlaceholderData ? undefined : list.data?.tickets[0]?.id
  if (id) {
    if (first) setFirst(null)
  } else if (firstId && first?.listed !== listed) setFirst({ listed, id: firstId })
  const shown = id ?? (wide ? first?.id : undefined)

  // Another ticket in the address takes the focus to it; the one of the address she opened does not
  const [openedAt] = useState(id)
  const [chose, setChose] = useState(false)
  if (id !== openedAt && !chose) setChose(true)

  // Back to the list on the phone, by a link that is gone: to the ticket she left or, when it is not in this page, to the title
  const page = useRef<HTMLDivElement>(null)
  const left = useRef(id)
  useEffect(() => {
    if (!id && left.current && document.activeElement === document.body) {
      const address = `${path}/${left.current}`
      const ticket = [...(page.current?.querySelectorAll<HTMLAnchorElement>('li a') ?? [])].find(({ pathname }) => pathname === address)
      if (ticket) ticket.focus()
      else giveFocusBack(null)
    }
    left.current = id
  }, [id, path])

  const nothing = list.data?.total === 0
  // Of a filter that had tickets, the last one may leave because of what she just did in it: that is still what she is reading
  const [filled, setFilled] = useState<string | null>(null)
  if (firstId && filled !== listed) setFilled(listed)
  const foundNothing = nothing && filters.active && filled !== listed
  const listPath = `${path}${address}`
  if (nothing && !filters.active && !id) {
    return (
      <div className="space-y-6">
        <Heading title={title} about={about} />
        {none}
      </div>
    )
  }

  return (
    <div ref={page} className="space-y-6">
      {showsList ? <Heading title={title} about={about} action={action} /> : <BackLink to={listPath}>{title}</BackLink>}
      <div className="grid items-start gap-8 lg:grid-cols-[22.5rem_minmax(0,1fr)] lg:gap-10">
        {showsList && <TicketList filters={filters} list={list} search={search} shown={shown} path={path} />}
        {/* Only hidden, so what was typed in it is there when the search is cleared */}
        {shown && (
          <div hidden={foundNothing} className="min-w-0">
            {conversation({
              id: shown,
              listPath,
              takesFocus: id !== undefined && chose,
              // From now on the address says which one it is: another search would change the first of the list
              onWriting: () => {
                if (!id) navigate(`${path}/${shown}${address}`, { replace: true, state: { keepsTheScroll: true } })
              },
            })}
          </div>
        )}
        {wide && foundNothing && notFound}
      </div>
    </div>
  )
}

function Heading({ title, about, action }: Readonly<Pick<TicketsLayoutProps<SupportTicketSummary>, 'title' | 'about' | 'action'>>) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        <h1 className="page-title">{title}</h1>
        {about && <p className="text-base text-muted">{about}</p>}
      </div>
      {action}
    </div>
  )
}
