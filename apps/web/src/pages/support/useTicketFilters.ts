import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { TICKET_STATUSES } from '@favo/shared'
import type { SupportTicketListQuery, TicketStatus } from '@favo/shared'
import { useDebounced } from '@/hooks/useDebounced'
import { useListPosition } from '@/hooks/useListPosition'

export const MAX_SEARCH_LENGTH = 200

/** The search, the situation and the page of the list of tickets, all in the address (SPEC-024, AC-2 and AC-3). */
export function useTicketFilters() {
  const [params, setParams] = useSearchParams()
  const { position, openPage, openSize } = useListPosition()
  const search = (params.get('search') ?? '').trim().slice(0, MAX_SEARCH_LENGTH)
  // An unknown one shows all of them
  const status = TICKET_STATUSES.find((option) => option === params.get('status'))
  const [typed, setTyped] = useState(search)

  /** A change goes back to the first page. */
  const filterBy = useCallback(
    (changes: { search?: string; status?: TicketStatus | '' }, replace = false) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value)
            else next.delete(key)
          }
          next.delete('page')
          return next
        },
        { replace },
      ),
    [setParams],
  )

  // The back button and the menu change the address under the field, which follows it
  const [seen, setSeen] = useState(search)
  if (seen !== search) {
    setSeen(search)
    if (typed.trim() !== search) setTyped(search)
  }

  const settled = useDebounced(typed)
  useEffect(() => {
    // Only what is still in the field: it may have been cleared, or followed the address, since
    if (settled === typed && typed.trim() !== search) filterBy({ search: typed.trim() }, true)
  }, [settled, typed, search, filterBy])

  const query = { search, status, ...position } satisfies SupportTicketListQuery
  return {
    query,
    typed,
    setTyped,
    active: search !== '' || status !== undefined,
    filterBy,
    clear: () => {
      setTyped('')
      filterBy({ search: '', status: '' })
    },
    openPage,
    openSize,
  }
}
