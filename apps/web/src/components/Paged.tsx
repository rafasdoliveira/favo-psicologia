import { useEffect, type ReactNode } from 'react'
import { Button } from '@/components/ui/index'

interface PagedProps {
  list: { total: number; page: number; size: number }
  /** `replace` when the page left does not exist, so going back does not return to it. */
  onPage: (page: number, replace?: boolean) => void
  children: ReactNode
}

/** One page of a list and the way to the others; a page past the end gives place to the last one. */
export function Paged({ list, onPage, children }: Readonly<PagedProps>) {
  const lastPage = Math.max(1, Math.ceil(list.total / list.size))
  const pastTheEnd = list.page > lastPage
  useEffect(() => {
    if (pastTheEnd) onPage(lastPage, true)
  }, [pastTheEnd, lastPage, onPage])
  if (pastTheEnd) return null

  return (
    <div className="space-y-3">
      {children}
      {lastPage > 1 && (
        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" disabled={list.page <= 1} onClick={() => onPage(list.page - 1)}>
            Anterior
          </Button>
          <span className="text-xs text-slate-500">
            Página {list.page} de {lastPage}
          </span>
          <Button variant="outline" disabled={list.page >= lastPage} onClick={() => onPage(list.page + 1)}>
            Próxima
          </Button>
        </div>
      )}
    </div>
  )
}
