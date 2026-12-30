import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { accountListQuerySchema, AUTH_MESSAGES, formatDateBr, isRealDate, PLATFORM_ADMIN_MESSAGES, saoPauloParts, validate } from '@favo/shared'
import type { AccountListFilters, AccountSummary } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { DateRangePicker } from '@/components/ui/date-picker'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Input,
  Label,
} from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { useSetAccountActive } from '@/hooks/mutations/useSetAccountActive'
import { usePlatformAccountsQuery } from '@/hooks/queries/usePlatformAccounts'
import { useConfirmFocus } from '@/hooks/useConfirmFocus'
import { useListPosition } from '@/hooks/useListPosition'
import { cn } from '@/lib/utils'

const SEARCH_DELAY_MS = 250
const FILTERS = ['search', 'status', 'from', 'to'] as const
type Filter = (typeof FILTERS)[number]

const STATUS_OPTIONS = [
  { value: '', label: 'Todas' },
  { value: 'active', label: 'Ativas' },
  { value: 'deactivated', label: 'Desativadas' },
] as const

/** `/admin/accounts`: the accounts of the platform, the newest first, found by the filters in the address (SPEC-014, SPEC-017). */
export function AccountsPage() {
  const [params, setParams] = useSearchParams()
  const typed = Object.fromEntries(FILTERS.map((key) => [key, params.get(key) ?? ''])) as Record<Filter, string>
  const checked = validate(accountListQuerySchema, typed)
  const filters: AccountListFilters = checked.success ? withoutPage(checked.data) : { search: '' }
  const setActive = useSetAccountActive()
  const title = useRef<HTMLHeadingElement>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const { position, openPage, openSize } = useListPosition(() => {
    // About an account that may not be on the next page
    dismissNotices()
    setError('')
  })
  const accounts = usePlatformAccountsQuery({ ...filters, ...position }, checked.success)

  /** A change of filter goes back to the first page (AC-10). */
  const filterBy = useCallback(
    (changes: Partial<Record<Filter, string>>, replace = false) => {
      dismissNotices()
      setError('')
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value)
            else next.delete(key)
          }
          next.delete('page')
          return next
        },
        { replace },
      )
    },
    [setParams],
  )

  const change = (id: string, active: boolean) => {
    dismissNotices()
    setError('')
    setActive.mutate(
      { id, active },
      {
        onSuccess: () => notifySuccess(active ? PLATFORM_ADMIN_MESSAGES.reactivated : PLATFORM_ADMIN_MESSAGES.deactivated),
        onError: () => setError(AUTH_MESSAGES.unexpected),
        // The button that had the focus was disabled, and may have given place to the other one
        onSettled: () => title.current?.focus(),
      },
    )
  }

  const filtered = FILTERS.some((key) => typed[key])
  const list = accounts.data
  const [cleared, setCleared] = useState(0)
  const clearFilters = () => {
    setCleared(cleared + 1)
    filterBy({ search: '', status: '', from: '', to: '' })
    // The button goes away with the empty list: the focus goes to where the next search starts
    searchField.current?.focus()
  }

  return (
    <div className="space-y-4">
      <h1 ref={title} tabIndex={-1} className="page-title focus:outline-none">
        Contas
      </h1>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <DataTable
        label="Contas"
        columns={COLUMNS}
        items={list?.accounts}
        idOf={(account) => account.id}
        // With a filter that is not valid nothing is asked
        query={{ isPending: checked.success && accounts.isPending, isError: accounts.isError, refetch: accounts.refetch }}
        filters={<AccountFilters current={typed} cleared={cleared} invalid={checked.success ? {} : checked.fields} onChange={filterBy} searchField={searchField} />}
        empty={PLATFORM_ADMIN_MESSAGES.noAccounts}
        noMatch={filtered ? { message: PLATFORM_ADMIN_MESSAGES.noMatch, onClear: clearFilters } : undefined}
        action={{ title: 'Ação', of: (account) => <AccountAction account={account} disabled={setActive.isPending} onChange={change} /> }}
        foot={list && (list.total === 1 ? '1 conta' : `${count.format(list.total)} contas`)}
        paging={{ list, position, loading: accounts.isPlaceholderData, onPage: openPage, onSize: openSize }}
      />
    </div>
  )
}

/** Blank, or a date the API takes (from 1900 to 2100). */
function isWhole(date: string) {
  return date === '' || (isRealDate(date) && date >= '1900-01-01' && date <= '2100-12-31')
}

function withoutPage({ page: _page, size: _size, ...filters }: AccountListFilters & { page: number; size: number }): AccountListFilters {
  return filters
}

interface AccountFiltersProps {
  current: Record<Filter, string>
  /** How many times "Limpar filtros" was chosen: it also takes what is typed and was not applied. */
  cleared: number
  invalid: Partial<Record<string, string>>
  onChange: (changes: Partial<Record<Filter, string>>, replace?: boolean) => void
  searchField: React.RefObject<HTMLInputElement>
}

function AccountFilters({ current, cleared, invalid, onChange, searchField }: Readonly<AccountFiltersProps>) {
  const [search, setSearch] = useState(current.search)
  const [period, setPeriod] = useState({ from: current.from, to: current.to })
  const [periodError, setPeriodError] = useState('')
  const [seen, setSeen] = useState({ ...current, cleared })

  // "Limpar filtros" and the back button change the address under the fields: they follow it in the same render
  // Each only when it is the one that changed, not to erase what is still being typed in the other
  if (seen.search !== current.search || seen.cleared !== cleared) {
    if (search.trim() !== current.search) setSearch(current.search)
  }
  if (seen.from !== current.from || seen.to !== current.to || seen.cleared !== cleared) {
    setPeriod({ from: current.from, to: current.to })
    setPeriodError('')
  }
  if (seen.search !== current.search || seen.from !== current.from || seen.to !== current.to || seen.cleared !== cleared) {
    setSeen({ ...current, cleared })
  }

  useEffect(() => {
    if (search.trim() === current.search) return
    const timer = setTimeout(() => onChange({ search: search.trim() }, true), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search, current.search, onChange])

  // Typed on the keyboard, a date passes through other years (0002, 0020...): it is applied once she stops
  useEffect(() => {
    if (period.from === current.from && period.to === current.to) return
    const timer = setTimeout(() => {
      // The accounts stay as they were until the period makes sense (AC-11): a year still being typed waits
      if (!isWhole(period.from) || !isWhole(period.to)) return
      if (period.from && period.to && period.from > period.to) {
        setPeriodError(PLATFORM_ADMIN_MESSAGES.period)
        return
      }
      setPeriodError('')
      onChange(period, true)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [period, current.from, current.to, onChange])

  const dateError = periodError || invalid.from || invalid.to
  const message = (id: string, text: string | undefined) =>
    text ? (
      <p id={id} role="alert" className="text-xs text-danger">
        {text}
      </p>
    ) : null

  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="w-full space-y-1.5 sm:w-72">
        <Label htmlFor="accounts-search">Buscar por nome ou e-mail</Label>
        <Input
          ref={searchField}
          id="accounts-search"
          type="search"
          maxLength={200}
          value={search}
          aria-invalid={Boolean(invalid.search)}
          aria-describedby={invalid.search ? 'accounts-search-error' : undefined}
          onChange={(event) => setSearch(event.target.value)}
        />
        {message('accounts-search-error', invalid.search)}
      </div>
      <div className="w-full space-y-1.5 sm:w-44">
        <Label htmlFor="accounts-status">Situação</Label>
        {/* A status of the address that is not valid is not among the options, and shows "Escolha" */}
        <Select
          id="accounts-status"
          value={current.status}
          options={STATUS_OPTIONS}
          aria-invalid={Boolean(invalid.status)}
          aria-describedby={invalid.status ? 'accounts-status-error' : undefined}
          onChange={(status) => onChange({ status })}
        />
        {message('accounts-status-error', invalid.status)}
      </div>
      <div className="w-full sm:w-80">
        <DateRangePicker
          name="Data de criação"
          labels={{ from: 'Criada de', to: 'até' }}
          value={period}
          onChange={(next) => {
            setPeriod(next)
            setPeriodError('')
          }}
          // Left by halves, a date would wait forever without a word
          onLeave={(left) => {
            if (!isWhole(left.from) || !isWhole(left.to)) setPeriodError(PLATFORM_ADMIN_MESSAGES.date)
          }}
          errorId={dateError ? 'accounts-period-error' : undefined}
        />
        {dateError ? <div className="mt-1.5">{message('accounts-period-error', dateError)}</div> : null}
      </div>
    </div>
  )
}

const dateOf = (instant: string) => formatDateBr(saoPauloParts(instant).date)
const count = new Intl.NumberFormat('pt-BR')

const column = columnsOf<AccountSummary>()
const COLUMNS = [
  column.accessor('name', {
    header: 'Conta',
    meta: { card: 'title', className: 'min-w-48 [overflow-wrap:anywhere]' },
    cell: (cell) => (
      <>
        {cell.getValue()}
        {/* The search finds it, and it tells apart two accounts with the same name */}
        <span className="block text-sm font-normal text-muted">{cell.row.original.email ?? 'Sem e-mail'}</span>
      </>
    ),
  }),
  column.accessor((account) => dateOf(account.createdAt), {
    id: 'createdAt',
    header: 'Criada em',
    meta: { className: 'whitespace-nowrap tabular-nums' },
  }),
  column.accessor('active', { header: 'Situação', meta: { card: 'plain' }, cell: (cell) => <StatusBadge active={cell.getValue()} /> }),
  column.accessor((account) => count.format(account.patients), { id: 'patients', header: 'Pacientes', meta: { align: 'right' } }),
  column.accessor((account) => count.format(account.appointmentsThisMonth), {
    id: 'appointments',
    header: 'Atend. no mês',
    meta: { align: 'right' },
  }),
  column.accessor((account) => (account.lastAccessAt ? dateOf(account.lastAccessAt) : 'Nunca'), {
    id: 'lastAccess',
    header: 'Último acesso',
    meta: { className: 'whitespace-nowrap tabular-nums' },
  }),
]

function StatusBadge({ active }: Readonly<{ active: boolean }>) {
  return (
    <span className={cn('rounded px-1.5 py-0.5 text-xs font-medium', active ? 'bg-primary-soft text-primary-strong' : 'bg-subtle text-muted')}>
      {active ? 'Ativa' : 'Desativada'}
    </span>
  )
}

interface AccountActionProps {
  account: AccountSummary
  disabled: boolean
  onChange: (id: string, active: boolean) => void
}

function AccountAction({ account, disabled, onChange }: Readonly<AccountActionProps>) {
  if (!account.active) {
    return (
      <Button variant="outline" aria-label={`Reativar ${account.name}`} disabled={disabled} onClick={() => onChange(account.id, true)}>
        Reativar
      </Button>
    )
  }
  return <DeactivateAccount account={account} disabled={disabled} onChange={onChange} />
}

function DeactivateAccount({ account, disabled, onChange }: Readonly<AccountActionProps>) {
  const focus = useConfirmFocus()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild onClick={focus.onOpen}>
        <Button variant="outline" aria-label={`Desativar ${account.name}`} disabled={disabled}>
          Desativar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent onCloseAutoFocus={focus.onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{PLATFORM_ADMIN_MESSAGES.confirmDeactivate(account.name)}</AlertDialogTitle>
          <AlertDialogDescription>{PLATFORM_ADMIN_MESSAGES.deactivateEffect}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction asChild>
            <Button
              variant="destructive"
              onClick={focus.confirm(() => onChange(account.id, false))}
            >
              Desativar conta
            </Button>
          </AlertDialogAction>
          <AlertDialogCancel asChild>
            <Button variant="outline">Voltar</Button>
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
