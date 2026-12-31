import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'

interface LinkTabsProps {
  /** The name of the group, for who does not see it. */
  label: string
  tabs: { label: string; to: string }[]
}

/** Links and not a `tablist`: each tab is an address, with its own place in the history of the browser. */
export function LinkTabs({ label, tabs }: Readonly<LinkTabsProps>) {
  const { pathname } = useLocation()
  const open = useRef<HTMLAnchorElement>(null)
  // On the phone the row scrolls sideways: the open tab is put in sight, without moving the page
  useLayoutEffect(() => {
    const row = open.current?.closest('nav')
    if (row && open.current) row.scrollLeft = open.current.offsetLeft - (row.clientWidth - open.current.offsetWidth) / 2
  }, [pathname])
  const before = useRef(pathname)
  useEffect(() => {
    // A link of a tab to another leaves the screen with its tab: the focus would be lost
    if (before.current !== pathname && document.activeElement === document.body) open.current?.focus({ preventScroll: true })
    before.current = pathname
  }, [pathname])
  return (
    <nav aria-label={label} className="relative -mx-5 overflow-x-auto px-5 lg:mx-0 lg:px-0">
      <ul className="flex w-max min-w-full gap-5 border-b border-line lg:gap-8">
        {tabs.map((tab) => {
          const isOpen = pathname === tab.to
          return (
            <li key={tab.to}>
              <Link
                ref={isOpen ? open : undefined}
                to={tab.to}
                aria-current={isOpen ? 'page' : undefined}
                className={cn(
                  '-mb-px block whitespace-nowrap rounded-t-sm border-b-[3px] px-1 pb-3 pt-1 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                  isOpen ? 'border-primary text-link' : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {tab.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
