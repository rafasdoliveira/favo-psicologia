import { hashKey, type QueryKey } from '@tanstack/react-query'

interface ListPage {
  total: number
  page: number
  size: number
}

/**
 * `placeholderData` of a list: the page on the screen stays while another page, or another size, of the same filters
 * loads, so the control she used is still there and keeps the focus (#125). `filters` ends the key of the query.
 */
export function keepWhilePaging<T extends ListPage>(filters: { page: number; size: number }) {
  return (previous: T | undefined, query: { queryKey: QueryKey } | undefined) => {
    if (!previous || !query) return undefined
    // A page past the end is being replaced by the last one: keeping it would ask for the replacement again and again
    if (previous.page > Math.max(1, Math.ceil(previous.total / previous.size))) return undefined
    return sameList(query.queryKey[query.queryKey.length - 1], filters) ? previous : undefined
  }
}

function sameList(previous: unknown, filters: object) {
  const position = { page: 0, size: 0 }
  return hashKey([{ ...(previous as object), ...position }]) === hashKey([{ ...filters, ...position }])
}
