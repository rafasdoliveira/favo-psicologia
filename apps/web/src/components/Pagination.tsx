import { useId } from 'react'
import { PAGE_SIZES, type PageSize } from '@favo/shared'
import { Button, Label, selectStyles } from '@/components/ui/index'
import type { ListPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'

interface PaginationProps {
  total: number
  position: ListPosition
  loading: boolean
  onPage: (page: number) => void
  onSize: (size: PageSize) => void
  className?: string
  /** The list around it already tells a screen reader how many there are. */
  silent?: boolean
}

const GAP = 'gap'

/** The first, the last and the pages next to the current one, with a gap where pages are left out. */
function pagesAround(current: number, last: number): (number | typeof GAP)[] {
  const shown = [...new Set([1, current - 1, current, current + 1, last])].filter((page) => page >= 1 && page <= last)
  return shown.flatMap((page, index) => (index > 0 && page - shown[index - 1] > 1 ? [GAP, page] : [page]))
}

/** The foot of a list: how many it has, how many per page and the way to the other pages (#125). */
export function Pagination({ total, position, loading, onPage, onSize, className, silent = false }: Readonly<PaginationProps>) {
  const sizeField = useId()
  const lastPage = Math.max(1, Math.ceil(total / position.size))
  const current = Math.min(position.page, lastPage)
  if (total <= PAGE_SIZES[0]) return null

  const first = (current - 1) * position.size + 1
  const last = Math.min(current * position.size, total)
  const Count = silent ? 'span' : 'output'
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-3', className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor={sizeField} className="font-normal text-muted">
            Itens por página
          </Label>
          <select
            id={sizeField}
            value={position.size}
            onChange={(event) => onSize(Number(event.target.value) as PageSize)}
            className={selectStyles}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>
        <Count className="text-sm text-muted tabular-nums">
          {loading ? 'Carregando...' : `${first.toLocaleString('pt-BR')}–${last.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')}`}
        </Count>
      </div>
      {lastPage > 1 && (
        <nav aria-label="Páginas" className="flex flex-wrap items-center gap-1">
          <Button variant="outline" disabled={current <= 1} onClick={() => onPage(current - 1)}>
            Anterior
          </Button>
          {/* On the phone the numbers do not fit beside the buttons */}
          <span className="px-2 text-xs text-muted sm:hidden">
            Página {current} de {lastPage}
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            {pagesAround(current, lastPage).map((page, index) =>
              page === GAP ? (
                <span key={`gap-${index}`} className="px-1 text-sm text-muted" aria-hidden="true">
                  …
                </span>
              ) : (
                <Button
                  key={page}
                  variant={page === current ? 'default' : 'ghost'}
                  aria-label={`Página ${page}`}
                  aria-current={page === current ? 'page' : undefined}
                  onClick={() => onPage(page)}
                  className="min-w-10 px-2 tabular-nums"
                >
                  {page}
                </Button>
              ),
            )}
          </span>
          <Button variant="outline" disabled={current >= lastPage} onClick={() => onPage(current + 1)}>
            Próxima
          </Button>
          {/* Last, so on the phone the other three stay on one line */}
          {current > 2 && (
            <Button variant="ghost" className="sm:hidden" onClick={() => onPage(1)}>
              Primeira
            </Button>
          )}
        </nav>
      )}
    </div>
  )
}
