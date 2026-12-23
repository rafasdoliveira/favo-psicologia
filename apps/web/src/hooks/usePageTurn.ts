import { useEffect, useRef } from 'react'

interface PageTurn {
  /** What the API answered; undefined while the first page loads. */
  list: { total: number; page: number; size: number } | undefined
  /** `replace` when the page left does not exist, so going back does not return to it. */
  onPage: (page: number, replace?: boolean) => void
}

/** Going from a page of a list to another: one past the end gives place to the last, and a new one is read from its start. */
export function usePageTurn<Items extends HTMLElement>({ list, onPage }: PageTurn) {
  const root = useRef<HTMLDivElement>(null)
  const items = useRef<Items>(null)
  const lastPage = list ? Math.max(1, Math.ceil(list.total / list.size)) : 1
  const pastTheEnd = list !== undefined && list.page > lastPage
  useEffect(() => {
    if (pastTheEnd) onPage(lastPage, true)
  }, [pastTheEnd, lastPage, onPage])

  const openPage = (page: number) => {
    onPage(page)
    // Unless the screen already took the focus elsewhere
    const focused = document.activeElement
    if (focused && focused !== document.body && !root.current?.contains(focused)) return
    items.current?.focus({ preventScroll: true })
    items.current?.scrollIntoView({ block: 'start' })
  }

  return { root, items, pastTheEnd, openPage }
}
