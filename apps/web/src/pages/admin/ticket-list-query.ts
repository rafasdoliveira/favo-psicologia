import { TICKET_STATUSES } from '@favo/shared'
import type { TicketStatus } from '@favo/shared'
import { readPosition, withPosition, type ListPosition } from '@/lib/page-param'

/** The status in the address; an unknown one is the open ones (AC-2). */
export function readStatus(params: URLSearchParams): TicketStatus {
  const value = params.get('status')
  return TICKET_STATUSES.find((status) => status === value) ?? 'open'
}

/** `?status=&page=&size=` of the list, without what is the default; the page of a ticket carries it to go back. */
export function listQuery(status: TicketStatus, position: ListPosition) {
  const params = new URLSearchParams()
  if (status !== 'open') params.set('status', status)
  const query = withPosition(params, position).toString()
  return query && `?${query}`
}

/** The list the page of a ticket came from. */
export function listPath(params: URLSearchParams) {
  return `/admin/tickets${listQuery(readStatus(params), readPosition(params))}`
}
