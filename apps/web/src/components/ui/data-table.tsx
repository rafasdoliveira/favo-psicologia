import type { ReactNode } from 'react'
import { createColumnHelper, flexRender, tableFeatures, useTable, type Cell, type ColumnDef, type Row } from '@tanstack/react-table'
import type { PageSize } from '@favo/shared'
import { Link } from 'react-router-dom'
import { LoadFailure } from '@/components/LoadFailure'
import { Pagination } from '@/components/Pagination'
import { Button } from '@/components/ui/index'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useKeepFocus } from '@/hooks/useKeepFocus'
import { usePageTurn } from '@/hooks/usePageTurn'
import type { ListPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'

interface ColumnLook {
  /** Numbers go to the right, with digits of the same width. */
  align?: 'right'
  /** On the card, the title and the line under it; the other columns are its label and value pairs. The title names the row. */
  card?: 'title' | 'subtitle'
  /** Of the cells in the table. */
  className?: string
  /** Of the title of the column. */
  titleClassName?: string
}

const features = tableFeatures({ columnMeta: {} as ColumnLook })
type Features = typeof features

/** The columns of a `DataTable`, made once outside the component: `columnsOf<Account>()`. */
export const columnsOf = <Item extends object>() => createColumnHelper<Features, Item>()

interface NoMatchProps {
  message: string
  onClear: () => void
  /** Of the button, "Limpar filtros" when absent. */
  clearLabel?: string
}

interface DataTableProps<Item extends object> {
  /** The name of the table, for who does not see it. */
  label: string
  /** A table on the phone too, for few and short columns that are compared down the page. */
  alwaysTable?: boolean
  // Each column has its own type of value
  // oxlint-disable-next-line typescript/no-explicit-any -- the library types a mixed list of columns this way
  columns: ColumnDef<Features, Item, any>[]
  items: Item[] | undefined
  idOf: (item: Item) => string
  query: { isPending: boolean; isError: boolean; refetch: () => unknown }
  /** When there is nothing yet: a sentence, with the button to create the first one when she can. */
  empty: ReactNode
  /** Given while there is a filter, in place of `empty`. */
  noMatch?: NoMatchProps
  filters?: ReactNode
  /** The page each row opens; the link is its title, so one column needs `card: 'title'`. */
  linkTo?: (item: Item) => string
  /** For who does not see the row, when its title alone does not say what the link opens; starts with the title. */
  linkName?: (item: Item) => string
  action?: { title: string; of: (item: Item) => ReactNode }
  /** A line under the rows, such as the total. */
  foot?: ReactNode
  paging?: {
    list: { total: number; page: number; size: number } | undefined
    position: ListPosition
    /** Another page is on its way (`isPlaceholderData`, with `keepWhilePaging`). */
    loading: boolean
    onPage: (page: number, replace?: boolean) => void
    onSize: (size: PageSize) => void
  }
}

const NONE: never[] = []
const ignorePage = () => {}

/** A list in one surface: the filters, a table from 1024 px or a card per item below, and the pages (ADR-028). */
export function DataTable<Item extends object>(props: Readonly<DataTableProps<Item>>) {
  const { label, columns, items, idOf, query, empty, noMatch, filters, foot, paging } = props
  const wide = useMediaQuery('(min-width: 1024px)')
  const table = useTable<Features, Item>({ features, columns, data: items ?? NONE, getRowId: idOf })
  const turn = usePageTurn<HTMLElement>({ list: paging?.list, onPage: paging?.onPage ?? ignorePage })
  useKeepFocus({ loaded: items !== undefined, failed: query.isError }, turn.items)
  const retry = () => {
    // Without items on the screen, the button gives place to "Carregando..."
    if (!items) turn.items.current?.focus()
    void query.refetch()
  }
  const rows = table.getRowModel().rows
  const hasRows = rows.length > 0 && !turn.pastTheEnd
  const isEmpty = items?.length === 0 && !turn.pastTheEnd
  const View = wide || props.alwaysTable ? TableView : CardsView

  return (
    <div ref={turn.root} className="overflow-hidden rounded-xl border border-line bg-surface">
      {filters && <div className="border-b border-line p-4">{filters}</div>}
      {/* Always there, so the focus of who opened a page that then failed stays in the list. The margin is the header's height */}
      <section
        ref={turn.items}
        // A region only where the focus goes to, when the page changes
        aria-label={paging && 'Itens da lista'}
        tabIndex={paging && -1}
        className="scroll-mt-16 focus:outline-none"
      >
        {query.isError && (
          <div className="p-4">
            <LoadFailure onRetry={retry} />
          </div>
        )}
        {/* What a screen reader hears after a search: always there, since a region that comes with its text may not be read, and
            read whole, not only the digit that changed */}
        <div aria-live="polite" aria-atomic="true">
          {/* A page past the end is giving place to the last one */}
          {(query.isPending || turn.pastTheEnd) && <p className="p-4 text-sm text-muted">Carregando...</p>}
          {isEmpty && (noMatch ? <p className="px-4 pt-4 text-sm text-muted">{noMatch.message}</p> : <div className="p-4 text-sm text-muted">{empty}</div>)}
          {/* The key makes other items with the same count a new text to read */}
          {hasRows && paging?.list && (
            <p key={rows.map((row) => row.id).join()} className="sr-only">
              {paging.loading ? `Carregando página ${paging.position.page}...` : countOf(paging.list)}
            </p>
          )}
        </div>
        {isEmpty && noMatch && (
          <div className="p-4 pt-3">
            <Button variant="outline" onClick={noMatch.onClear}>
              {noMatch.clearLabel ?? 'Limpar filtros'}
            </Button>
          </div>
        )}
        {hasRows && (
          // Beside an open menu, 1024 px may not fit every column: the table then scrolls in here, not the page. `relative`
          // keeps in it the hidden titles, which are absolute and would widen the page
          <div className="relative overflow-x-auto" aria-busy={paging?.loading ?? false}>
            <View label={label} table={table} rows={rows} linkTo={props.linkTo} linkName={props.linkName} action={props.action} />
          </div>
        )}
      </section>
      {hasRows && foot && <div className="border-t border-line px-4 py-2 text-xs text-muted">{foot}</div>}
      {hasRows && paging?.list && (
        <Pagination
          className="border-t border-line px-4 py-3"
          total={paging.list.total}
          position={paging.position}
          loading={paging.loading}
          onPage={turn.openPage}
          onSize={paging.onSize}
          silent
        />
      )}
    </div>
  )
}

/** "45 itens, página 2 de 5"; without the page when there is only one. */
function countOf({ total, page, size }: { total: number; page: number; size: number }) {
  const lastPage = Math.ceil(total / size)
  const items = total === 1 ? '1 item' : `${total.toLocaleString('pt-BR')} itens`
  return lastPage > 1 ? `${items}, página ${page} de ${lastPage}` : items
}

interface ViewProps<Item extends object> extends Pick<DataTableProps<Item>, 'label' | 'linkTo' | 'linkName' | 'action'> {
  table: ReturnType<typeof useTable<Features, Item>>
  rows: Row<Features, Item>[]
}

function TableView<Item extends object>({ label, table, rows, linkTo, linkName, action }: Readonly<ViewProps<Item>>) {
  const titleLook = 'whitespace-nowrap px-4 py-2 text-left font-medium'
  return (
    <table aria-label={label} className="w-full text-sm">
      <thead className="bg-canvas text-xs font-medium text-muted">
        <tr>
          {table.getFlatHeaders().map((header) => {
            const look = header.column.columnDef.meta
            return (
              <th key={header.id} scope="col" className={cn(titleLook, look?.align === 'right' && 'text-right', look?.titleClassName)}>
                {titleOf(header.column.columnDef)}
              </th>
            )
          })}
          {action && (
            <th scope="col" className={titleLook}>
              <span className="sr-only">{action.title}</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((row) => {
          const to = linkTo?.(row.original)
          return (
            <tr key={row.id} className={cn(to && 'focus-within:bg-canvas hover:bg-canvas')}>
              {row.getAllCells().map((cell) => {
                const look = cell.column.columnDef.meta
                if (look?.card === 'title') {
                  return (
                    <th key={cell.id} scope="row" className={cn('relative break-words px-4 py-3 text-left font-medium text-ink', look.className)}>
                      <RowTitle to={to} name={linkName?.(row.original)}>
                        {content(cell)}
                      </RowTitle>
                    </th>
                  )
                }
                return (
                  <td key={cell.id} className={cn('relative px-4 py-3 text-body', look?.align === 'right' && 'text-right tabular-nums text-ink', look?.className)}>
                    {content(cell)}
                    {/* Until 2026 Safari ignored `relative` on a `<tr>`: a link over the row would cover the whole table and open another item */}
                    {to && <Link to={to} aria-hidden tabIndex={-1} className="absolute inset-0" />}
                  </td>
                )
              })}
              {action && <td className="px-4 py-2 text-right">{action.of(row.original)}</td>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** The same data, in the order of the columns. */
function CardsView<Item extends object>({ label, rows, linkTo, linkName, action }: Readonly<ViewProps<Item>>) {
  return (
    <ul aria-label={label} className="divide-y divide-line">
      {rows.map((row) => {
        const cells = row.getAllCells()
        const title = cells.find((cell) => cell.column.columnDef.meta?.card === 'title')
        const subtitle = cells.find((cell) => cell.column.columnDef.meta?.card === 'subtitle')
        const details = cells.filter((cell) => !cell.column.columnDef.meta?.card)
        return (
          <li key={row.id} className={cn('space-y-3 px-4 py-3 text-sm', linkTo && 'relative hover:bg-canvas')}>
            <div className="min-w-0 space-y-1">
              {title && (
                <p className="break-words font-medium text-ink">
                  <RowTitle to={linkTo?.(row.original)} name={linkName?.(row.original)}>
                    {content(title)}
                  </RowTitle>
                </p>
              )}
              {subtitle && (
                <p className="text-muted [overflow-wrap:anywhere]">
                  {content(subtitle)}
                </p>
              )}
            </div>
            {details.length > 0 && (
              <dl className={cn('grid gap-x-4 gap-y-2', details.length > 1 && 'grid-cols-2 sm:grid-cols-3')}>
                {details.map((cell) => (
                  <div key={cell.id} className="min-w-0">
                    <dt className="text-xs text-muted">{titleOf(cell.column.columnDef)}</dt>
                    <dd className="break-words tabular-nums text-ink">
                      {content(cell)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {action && <div className="relative w-fit">{action.of(row.original)}</div>}
          </li>
        )
      })}
    </ul>
  )
}

/** Only a text, since the card uses it as a label; read the same way in both, so another kind is missed at any width. */
function titleOf({ header }: { header?: unknown }) {
  return typeof header === 'string' ? header : null
}

// The component `FlexRender` returns types that React 18 does not have
function content<Item extends object>(cell: Cell<Features, Item>) {
  return flexRender(cell.column.columnDef.cell, cell.getContext())
}

/** The link covers what is `relative` around it, the whole card or the first cell of the row, and the focus is drawn there. */
function RowTitle({ to, name, children }: Readonly<{ to?: string; name?: string; children: ReactNode }>) {
  if (!to) return children
  return (
    <Link
      to={to}
      aria-label={name}
      className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary"
    >
      {children}
    </Link>
  )
}
