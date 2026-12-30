import { useId } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PAGE_SIZES, type PageSize } from '@favo/shared'
import { Button, Label } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { useWideScreen } from '@/hooks/useMediaQuery'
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
  /** The form of the phone at any width, for a list in a narrow column. */
  narrow?: boolean
}

const GAP = 'gap'
const SIZES = PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))
const number = (value: number) => value.toLocaleString('pt-BR')

/** The first, the last and the pages next to the current one, with a gap where pages are left out. */
function pagesAround(current: number, last: number): (number | typeof GAP)[] {
  const shown = [...new Set([1, current - 1, current, current + 1, last])].filter((page) => page >= 1 && page <= last)
  return shown.flatMap((page, index) => (index > 0 && page - shown[index - 1] > 1 ? [GAP, page] : [page]))
}

/** The foot of a list: how many it has and the way to the other pages; on the computer, also how many per page (SPEC-022, AC-10 to AC-12). */
export function Pagination({ total, position, loading, onPage, onSize, className, silent = false, narrow = false }: Readonly<PaginationProps>) {
  const sizeField = useId()
  const wide = useWideScreen() && !narrow
  const lastPage = Math.max(1, Math.ceil(total / position.size))
  const current = Math.min(position.page, lastPage)
  if (total <= PAGE_SIZES[0]) return null

  const first = (current - 1) * position.size + 1
  const last = Math.min(current * position.size, total)
  const Count = silent ? 'span' : 'output'
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-3', className)}>
      <div className="flex items-center gap-3">
        {wide && (
          <>
            <Label htmlFor={sizeField} className="font-normal text-muted">
              Itens por página
            </Label>
            <Select
              id={sizeField}
              value={String(position.size)}
              options={SIZES}
              onChange={(size) => onSize(Number(size) as PageSize)}
              className="w-20"
            />
          </>
        )}
        <Count className="text-sm text-muted tabular-nums">
          {loading ? 'Carregando...' : `${number(first)} a ${number(last)} de ${number(total)}`}
        </Count>
      </div>
      {lastPage > 1 && (
        <nav aria-label="Páginas" className="flex items-center gap-1">
          <Button variant="soft" aria-label="Página anterior" disabled={current <= 1} onClick={() => onPage(current - 1)} className="w-[2.875rem] px-0">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </Button>
          {!wide && (
            <span className="px-2 text-sm font-semibold text-ink tabular-nums">
              {number(current)} de {number(lastPage)}
            </span>
          )}
          {wide &&
            pagesAround(current, lastPage).map((page, index) =>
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
                  className="min-w-[2.875rem] px-2 tabular-nums"
                >
                  {number(page)}
                </Button>
              ),
            )}
          <Button variant="soft" aria-label="Próxima página" disabled={current >= lastPage} onClick={() => onPage(current + 1)} className="w-[2.875rem] px-0">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  )
}
