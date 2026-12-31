import type { ComponentProps, ReactNode } from 'react'
import { createColumnHelper, flexRender, tableFeatures, useTable, type Cell, type ColumnDef, type Row } from '@tanstack/react-table'
import type { PageSize } from '@favo/shared'
import { Link } from 'react-router-dom'
import { LoadFailure } from '@/components/LoadFailure'
import { Pagination } from '@/components/Pagination'
import { Button } from '@/components/ui/index'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { useKeepFocus } from '@/hooks/useKeepFocus'
import { usePageTurn } from '@/hooks/usePageTurn'
import type { ListPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'

interface ColumnLook {
  /** Numbers go to the right, with digits of the same width. */
  align?: 'right'
  /**
   * On the phone, where each item is a row without columns (SPEC-022, AC-13): the title, which names the row in the table too;
   * a value that explains itself, under the title or beside it. The others go under it with their label, as "Pacientes: 24".
   */
  card?: 'title' | 'plain' | 'beside'
  /** Of only one of the two looks. */
  only?: 'table' | 'phone'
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
  /** What each row opens is a drawer, over this page. */
  opensDrawer?: boolean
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

/** A list in one surface: the filters, a table from 1024 px or a row per item below, and the pages (ADR-028). */
export function DataTable<Item extends object>(props: Readonly<DataTableProps<Item>>) {
  const { label, columns, items, idOf, query, empty, noMatch, filters, foot, paging } = props
  const wide = useWideScreen()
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
  const View = wide || props.alwaysTable ? TableView : RowsView

  return (
    <div ref={turn.root}>
      {filters && <div className="pb-5 lg:pb-6">{filters}</div>}
      {/* Always there, so the focus of who opened a page that then failed stays in the list. */}
      <section
        ref={turn.items}
        // A region only where the focus goes to, when the page changes
        aria-label={paging && 'Itens da lista'}
        tabIndex={paging && -1}
        className="scroll-mt-4 focus:outline-none"
      >
        {query.isError && (
          <div className="border-t border-line py-4">
            <LoadFailure onRetry={retry} />
          </div>
        )}
        {/* What a screen reader hears after a search: always there, since a region that comes with its text may not be read, and
            read whole, not only the digit that changed */}
        <div aria-live="polite" aria-atomic="true">
          {/* A page past the end is giving place to the last one */}
          {(query.isPending || turn.pastTheEnd) && <p className="border-t border-line py-4 text-sm text-muted">Carregando...</p>}
          {isEmpty && (noMatch ? <p className="break-words border-t border-line pt-4 text-base text-muted">{noMatch.message}</p> : <div className="border-t border-line py-4 text-base text-muted">{empty}</div>)}
          {/* The key makes other items with the same count a new text to read */}
          {hasRows && paging?.list && (
            <p key={rows.map((row) => row.id).join()} className="sr-only">
              {paging.loading ? `Carregando página ${paging.position.page}...` : countOf(paging.list)}
            </p>
          )}
        </div>
        {isEmpty && noMatch && (
          <div className="pt-3">
            <Button variant="outline" onClick={noMatch.onClear}>
              {noMatch.clearLabel ?? 'Limpar filtros'}
            </Button>
          </div>
        )}
        {hasRows && (
          // Beside an open menu, 1024 px may not fit every column: the table then scrolls in here, not the page. `relative`
          // keeps in it the hidden titles, which are absolute and would widen the page
          <div className="relative overflow-x-auto" aria-busy={paging?.loading ?? false}>
            <View label={label} table={table} rows={rows} linkTo={props.linkTo} linkName={props.linkName} opensDrawer={props.opensDrawer} action={props.action} />
          </div>
        )}
      </section>
      {hasRows && foot && <div className="border-t border-line pt-3 text-sm text-muted">{foot}</div>}
      {hasRows && paging?.list && (
        <Pagination
          className="border-t border-line pt-5"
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

interface ViewProps<Item extends object> extends Pick<DataTableProps<Item>, 'label' | 'linkTo' | 'linkName' | 'opensDrawer' | 'action'> {
  table: ReturnType<typeof useTable<Features, Item>>
  rows: Row<Features, Item>[]
}

function TableView<Item extends object>({ label, table, rows, linkTo, linkName, opensDrawer, action }: Readonly<ViewProps<Item>>) {
  const titleLook = 'whitespace-nowrap py-3 pr-6 text-left font-medium last:pr-0'
  return (
    <table aria-label={label} className="w-full text-base">
      <thead className="border-b border-line text-sm font-medium text-muted">
        <tr>
          {table.getFlatHeaders().filter((header) => header.column.columnDef.meta?.only !== 'phone').map((header) => {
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
      <tbody className="divide-y divide-line border-b border-line">
        {rows.map((row) => {
          const to = linkTo?.(row.original)
          return (
            <tr key={row.id} className={cn(to && 'focus-within:bg-canvas hover:bg-canvas')}>
              {row.getAllCells().filter((cell) => cell.column.columnDef.meta?.only !== 'phone').map((cell) => {
                const look = cell.column.columnDef.meta
                if (look?.card === 'title') {
                  return (
                    <th key={cell.id} scope="row" className={cn('relative break-words py-4 pr-6 text-left font-semibold text-ink last:pr-0', look.className)}>
                      <RowTitle to={to} name={linkName?.(row.original)} opensDrawer={opensDrawer}>
                        {content(cell)}
                      </RowTitle>
                    </th>
                  )
                }
                return (
                  <td key={cell.id} className={cn('relative py-4 pr-6 text-body last:pr-0', look?.align === 'right' && 'text-right tabular-nums text-ink', look?.className)}>
                    {content(cell)}
                    {/* Until 2026 Safari ignored `relative` on a `<tr>`: a link over the row would cover the whole table and open another item */}
                    {to && <RowLink to={to} opensDrawer={opensDrawer} aria-hidden tabIndex={-1} className="absolute inset-0" />}
                  </td>
                )
              })}
              {action && <td className="py-2">{action.of(row.original)}</td>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** On the phone: what names the item first, and the other values under or beside it. */
function RowsView<Item extends object>({ label, rows, linkTo, linkName, opensDrawer, action }: Readonly<ViewProps<Item>>) {
  return (
    <ul aria-label={label} className="divide-y divide-line border-y border-line">
      {rows.map((row) => {
        const cells = row.getAllCells().filter((cell) => cell.column.columnDef.meta?.only !== 'table')
        const at = (place?: ColumnLook['card']) => cells.filter((cell) => cell.column.columnDef.meta?.card === place)
        const under = cells.filter((cell) => !['title', 'beside'].includes(cell.column.columnDef.meta?.card ?? ''))
        const beside = at('beside')
        return (
          <li key={row.id} className={cn('space-y-2 py-3 text-base', linkTo && 'relative hover:bg-canvas')}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                {at('title').map((cell) => (
                  <p key={cell.id} className="break-words font-semibold text-ink">
                    <RowTitle to={linkTo?.(row.original)} name={linkName?.(row.original)} opensDrawer={opensDrawer}>
                      {content(cell)}
                    </RowTitle>
                  </p>
                ))}
                {under.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                    {under.map((cell) => (
                      <div key={cell.id} className="min-w-0 tabular-nums [overflow-wrap:anywhere]">
                        {cell.column.columnDef.meta?.card !== 'plain' && `${titleOf(cell.column.columnDef)}: `}
                        {content(cell)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {beside.length > 0 && (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 text-sm text-body tabular-nums">
                  {beside.map((cell) => (
                    <div key={cell.id}>{content(cell)}</div>
                  ))}
                </div>
              )}
            </div>
            {action && <div className="relative w-fit">{action.of(row.original)}</div>}
          </li>
        )
      })}
    </ul>
  )
}

/** Only a text, since the row of the phone uses it as a label; read the same way in both, so another kind is missed at any width. */
function titleOf({ header }: { header?: unknown }) {
  return typeof header === 'string' ? header : null
}

// The component `FlexRender` returns types that React 18 does not have
function content<Item extends object>(cell: Cell<Features, Item>) {
  return flexRender(cell.column.columnDef.cell, cell.getContext())
}

/** The link covers what is `relative` around it, the whole row of the phone or the first cell of the table, and the focus is drawn there. */
function RowTitle({ to, name, opensDrawer, children }: Readonly<{ to?: string; name?: string; opensDrawer?: boolean; children: ReactNode }>) {
  if (!to) return children
  return (
    <RowLink
      to={to}
      opensDrawer={opensDrawer}
      aria-label={name}
      className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary"
    >
      {children}
    </RowLink>
  )
}

function RowLink({ to, opensDrawer, ...props }: Readonly<Omit<ComponentProps<typeof Link>, 'to'> & { to: string; opensDrawer?: boolean }>) {
  const drawer = useDrawerLink(to)
  return <Link {...(opensDrawer ? drawer : { to })} {...props} />
}
