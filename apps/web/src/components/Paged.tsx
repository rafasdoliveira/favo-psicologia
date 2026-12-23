import type { ReactNode } from 'react'
import type { PageSize } from '@favo/shared'
import { Pagination } from '@/components/Pagination'
import { usePageTurn } from '@/hooks/usePageTurn'
import type { ListPosition } from '@/lib/page-param'

interface PagedProps {
  /** What the API answered, which is still the page before while `loading`. */
  list: { total: number; page: number; size: number }
  /** The page and the size asked for. */
  position: ListPosition
  /** Another page is on its way (`isPlaceholderData`, with `keepWhilePaging`). */
  loading: boolean
  /** `replace` when the page left does not exist, so going back does not return to it. */
  onPage: (page: number, replace?: boolean) => void
  onSize: (size: PageSize) => void
  children: ReactNode
}

/** One page of a list and the way to the others; a page past the end gives place to the last one. */
export function Paged({ list, position, loading, onPage, onSize, children }: Readonly<PagedProps>) {
  const { root, items, pastTheEnd, openPage } = usePageTurn<HTMLElement>({ list, onPage })
  if (pastTheEnd) return null

  return (
    <div ref={root} className="space-y-3">
      {/* The margin is the height of the header, which stays over the page */}
      <section ref={items} aria-label="Itens da lista" tabIndex={-1} aria-busy={loading} className="scroll-mt-16 focus:outline-none">
        {children}
      </section>
      <Pagination total={list.total} position={position} loading={loading} onPage={openPage} onSize={onSize} />
    </div>
  )
}
