import { useState, Fragment } from 'react'
import {
  useReactTable, getCoreRowModel, getPaginationRowModel,
  getSortedRowModel, flexRender,
  type ColumnDef, type SortingState, type RowSelectionState,
  type PaginationState, type Updater,
} from '@tanstack/react-table'
import {
  ArrowUp, ArrowDown, ArrowUpDown, ChevronLeft, ChevronRight,
  ChevronsLeft, ChevronsRight, MoreHorizontal, Inbox,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  Checkbox,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/index'
import { cn } from '@/lib/utils'

// ── Types ────────────────────────────────────────────────────────────────────

export interface DropdownAction<TData> {
  label: string
  icon?: LucideIcon
  onClick: (row: TData) => void
  destructive?: boolean
  separator?: boolean
  disabled?: boolean | ((row: TData) => boolean)
  hidden?: (row: TData) => boolean
}

export interface IconAction<TData> {
  icon: LucideIcon
  label: string
  onClick: (row: TData) => void
  className?: string
  hidden?: (row: TData) => boolean
  disabled?: boolean | ((row: TData) => boolean)
}

export interface DataTableServerPagination {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}

interface DataTableProps<TData> {
  columns: ColumnDef<TData>[]
  data: TData[]
  isLoading?: boolean
  emptyMessage?: string
  emptyDescription?: string
  serverPagination?: DataTableServerPagination
  defaultPageSize?: number
  onRowSelectionChange?: (rows: TData[]) => void
  getRowId?: (row: TData, index: number) => string
}

// ── Internal helpers ──────────────────────────────────────────────────────────

function SortIcon({ sorted }: Readonly<{ sorted: false | 'asc' | 'desc' }>) {
  if (sorted === 'asc')  return <ArrowUp   className="h-3 w-3" />
  if (sorted === 'desc') return <ArrowDown  className="h-3 w-3" />
  return <ArrowUpDown className="h-3 w-3 text-slate-300" />
}

// ── Column helpers ────────────────────────────────────────────────────────────

export function createSelectColumn<TData>(): ColumnDef<TData> {
  return {
    id: '_select',
    size: 40,
    enableSorting: false,
    header: ({ table }) => {
      let checked: boolean | 'indeterminate' = false
      if (table.getIsAllPageRowsSelected()) checked = true
      else if (table.getIsSomePageRowsSelected()) checked = 'indeterminate'
      return (
        <Checkbox
          checked={checked}
          onCheckedChange={v => table.toggleAllPageRowsSelected(v === true)}
          aria-label="Selecionar todos"
        />
      )
    },
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={v => row.toggleSelected(v === true)}
        aria-label="Selecionar linha"
        onClick={e => e.stopPropagation()}
      />
    ),
  }
}

export function createDropdownActionsColumn<TData>(
  getActions: (row: TData) => DropdownAction<TData>[]
): ColumnDef<TData> {
  return {
    id: '_dropdown_actions',
    size: 48,
    enableSorting: false,
    header: () => null,
    cell: ({ row }) => {
      const actions = getActions(row.original).filter(a => !a.hidden?.(row.original))
      if (!actions.length) return null
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              onClick={e => e.stopPropagation()}
              aria-label="Ações"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Ações</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {actions.map(action => (
              <Fragment key={action.label}>
                {action.separator && <DropdownMenuSeparator />}
                <DropdownMenuItem
                  destructive={action.destructive}
                  disabled={
                    typeof action.disabled === 'function'
                      ? action.disabled(row.original)
                      : action.disabled
                  }
                  onClick={() => action.onClick(row.original)}
                >
                  {action.icon && <action.icon className="h-4 w-4" />}
                  {action.label}
                </DropdownMenuItem>
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
  }
}

export function createIconActionsColumn<TData>(
  getActions: (row: TData) => IconAction<TData>[]
): ColumnDef<TData> {
  return {
    id: '_icon_actions',
    size: 120,
    enableSorting: false,
    header: () => null,
    cell: ({ row }) => {
      const actions = getActions(row.original).filter(a => !a.hidden?.(row.original))
      if (!actions.length) return null
      return (
        <div className="flex items-center gap-1">
          {actions.map(action => {
            const disabled =
              typeof action.disabled === 'function'
                ? action.disabled(row.original)
                : action.disabled
            return (
              <button
                key={action.label}
                title={action.label}
                disabled={disabled}
                onClick={e => { e.stopPropagation(); action.onClick(row.original) }}
                className={cn(
                  'flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors disabled:opacity-40',
                  action.className ??
                    'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                )}
              >
                <action.icon className="h-3 w-3" />
                <span className="hidden sm:inline">{action.label}</span>
              </button>
            )
          })}
        </div>
      )
    },
  }
}

// ── Pagination controls ───────────────────────────────────────────────────────

const PAGE_SIZES = ['10', '25', '50', '100']
const SKELETON_KEYS = ['a', 'b', 'c', 'd', 'e']

interface PaginationBarProps {
  pageIndex: number
  pageSize: number
  total: number
  selectedCount: number
  canPrevious: boolean
  canNext: boolean
  pageCount: number
  onFirst: () => void
  onPrev: () => void
  onNext: () => void
  onLast: () => void
  onPageSizeChange: (size: number) => void
}

function PaginationBar({
  pageIndex, pageSize, total, selectedCount, pageCount,
  canPrevious, canNext,
  onFirst, onPrev, onNext, onLast, onPageSizeChange,
}: Readonly<PaginationBarProps>) {
  const start = total === 0 ? 0 : pageIndex * pageSize + 1
  const end   = Math.min((pageIndex + 1) * pageSize, total)

  const buttons = [
    { icon: ChevronsLeft,  label: 'Primeira', fn: onFirst, disabled: !canPrevious },
    { icon: ChevronLeft,   label: 'Anterior',  fn: onPrev,  disabled: !canPrevious },
    { icon: ChevronRight,  label: 'Próxima',   fn: onNext,  disabled: !canNext },
    { icon: ChevronsRight, label: 'Última',    fn: onLast,  disabled: !canNext },
  ]

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-1 py-3">
      <p className="text-xs text-slate-400">
        {selectedCount > 0 && (
          <span className="mr-3 font-medium text-slate-600">
            {selectedCount} selecionado{selectedCount === 1 ? '' : 's'}
          </span>
        )}
        {total === 0 ? 'Sem registros' : `${start}–${end} de ${total}`}
      </p>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 whitespace-nowrap">Linhas por página</span>
          <Select value={String(pageSize)} onValueChange={v => onPageSizeChange(Number(v))}>
            <SelectTrigger className="h-7 w-16 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map(s => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <span className="text-xs text-slate-500 whitespace-nowrap">
          Página {pageIndex + 1} de {Math.max(1, pageCount)}
        </span>

        <div className="flex items-center gap-0.5">
          {buttons.map(({ icon: Icon, label, fn, disabled }) => (
            <button
              key={label}
              onClick={fn}
              disabled={disabled}
              title={label}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── DataTable ────────────────────────────────────────────────────────────────

export function DataTable<TData>({
  columns,
  data,
  isLoading = false,
  emptyMessage = 'Nenhum resultado encontrado.',
  emptyDescription,
  serverPagination,
  defaultPageSize = 10,
  onRowSelectionChange,
  getRowId,
}: Readonly<DataTableProps<TData>>) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [internalPagination, setInternalPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: serverPagination?.pageSize ?? defaultPageSize,
  })

  const isServer = !!serverPagination
  const paginationState: PaginationState = isServer
    ? { pageIndex: serverPagination.page, pageSize: serverPagination.pageSize }
    : internalPagination

  const handlePaginationChange = (updater: Updater<PaginationState>) => {
    const next = typeof updater === 'function' ? updater(paginationState) : updater
    if (isServer) {
      if (next.pageIndex !== serverPagination.page)    serverPagination.onPageChange(next.pageIndex)
      if (next.pageSize !== serverPagination.pageSize) serverPagination.onPageSizeChange(next.pageSize)
    } else {
      setInternalPagination(next)
    }
  }

  const total     = isServer ? serverPagination.total : data.length
  const pageCount = isServer
    ? Math.ceil(serverPagination.total / serverPagination.pageSize)
    : 0

  const table = useReactTable<TData>({
    data,
    columns,
    state: { sorting, rowSelection, pagination: paginationState },
    getRowId,
    enableRowSelection: true,
    onSortingChange: setSorting,
    onRowSelectionChange: updater => {
      const next = typeof updater === 'function' ? updater(rowSelection) : updater
      setRowSelection(next)
      if (onRowSelectionChange) {
        const selected = Object.keys(next)
          .filter(k => next[k])
          .map(k => table.getRowModel().rowsById[k]?.original)
          .filter((r): r is TData => r !== undefined)
        onRowSelectionChange(selected)
      }
    },
    onPaginationChange: handlePaginationChange,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    ...(isServer
      ? { manualPagination: true, pageCount }
      : { getPaginationRowModel: getPaginationRowModel() }),
  })

  const rows      = table.getRowModel().rows
  const colCount  = table.getAllColumns().length
  const allCols   = table.getAllColumns()
  const selectedCount = table.getFilteredSelectedRowModel().rows.length
  const derivedPageCount = isServer ? pageCount : table.getPageCount()

  function renderRows() {
    if (isLoading) {
      return SKELETON_KEYS.slice(0, Math.min(paginationState.pageSize, 5)).map(id => (
        <tr key={id}>
          {allCols.map(col => (
            <td key={col.id} className="px-3 py-3">
              <div className="h-4 rounded bg-slate-100 animate-pulse" />
            </td>
          ))}
        </tr>
      ))
    }

    if (rows.length === 0) {
      return (
        <tr>
          <td colSpan={colCount} className="py-16 text-center">
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <Inbox className="h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-500">{emptyMessage}</p>
              {emptyDescription && <p className="text-xs">{emptyDescription}</p>}
            </div>
          </td>
        </tr>
      )
    }

    return rows.map(row => (
      <tr
        key={row.id}
        data-selected={row.getIsSelected()}
        className="hover:bg-slate-50/60 data-[selected=true]:bg-verde-claro/40 transition-colors"
      >
        {row.getVisibleCells().map(cell => (
          <td key={cell.id} className="px-3 py-2.5">
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </td>
        ))}
      </tr>
    ))
  }

  return (
    <div className="w-full">
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50">
            {table.getHeaderGroups().map(hg => (
              <tr key={hg.id}>
                {hg.headers.map(header => {
                  const thClass = 'px-3 py-2.5 text-left text-xs font-medium text-slate-500'
                  const thStyle = { width: header.column.columnDef.size }
                  if (header.isPlaceholder) {
                    return <th key={header.id} style={thStyle} className={thClass} />
                  }
                  const canSort = header.column.getCanSort()
                  const content = canSort ? (
                    <button
                      onClick={header.column.getToggleSortingHandler()}
                      className="flex items-center gap-1 hover:text-slate-800 transition-colors"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      <SortIcon sorted={header.column.getIsSorted()} />
                    </button>
                  ) : flexRender(header.column.columnDef.header, header.getContext())
                  return (
                    <th key={header.id} style={thStyle} className={thClass}>
                      {content}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>

          <tbody className="divide-y divide-slate-100 bg-white">
            {renderRows()}
          </tbody>
        </table>
      </div>

      <PaginationBar
        pageIndex={paginationState.pageIndex}
        pageSize={paginationState.pageSize}
        total={total}
        selectedCount={selectedCount}
        pageCount={derivedPageCount}
        canPrevious={table.getCanPreviousPage()}
        canNext={table.getCanNextPage()}
        onFirst={() => table.setPageIndex(0)}
        onPrev={() => table.previousPage()}
        onNext={() => table.nextPage()}
        onLast={() => table.setPageIndex(Math.max(0, derivedPageCount - 1))}
        onPageSizeChange={size => table.setPageSize(size)}
      />
    </div>
  )
}
