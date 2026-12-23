import { DEFAULT_PAGE_SIZE, PAGE_SIZES, type PageSize } from '@favo/shared'

/** Where a list is: its page and how many items a page has (#125). */
export interface ListPosition {
  page: number
  size: PageSize
}

export const FIRST_PAGE: ListPosition = { page: 1, size: DEFAULT_PAGE_SIZE }

/** The page of the list in the address, 1 when it is not one. */
export function readPage(params: URLSearchParams) {
  const value = params.get('page')
  return value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1
}

/** The page and its size in the address; a size the list does not offer is the first one. */
export function readPosition(params: URLSearchParams): ListPosition {
  const size = PAGE_SIZES.find((option) => String(option) === params.get('size')) ?? DEFAULT_PAGE_SIZE
  return { page: readPage(params), size }
}

/** The address with this position, keeping the filters; what is the default is left out. */
export function withPosition(current: URLSearchParams, { page, size }: ListPosition) {
  const next = new URLSearchParams(current)
  next.delete('page')
  next.delete('size')
  if (page > 1) next.set('page', String(page))
  if (size !== DEFAULT_PAGE_SIZE) next.set('size', String(size))
  return next
}

/** `?page=&size=` of a list; the pages of one item carry it too, to go back to where she was. */
export function positionQuery(position: ListPosition) {
  const query = withPosition(new URLSearchParams(), position).toString()
  return query && `?${query}`
}
