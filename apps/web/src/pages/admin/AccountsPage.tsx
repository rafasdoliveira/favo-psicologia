import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { accountListQuerySchema, AUTH_MESSAGES, formatDateBr, isRealDate, PLATFORM_ADMIN_MESSAGES, saoPauloParts, validate } from '@favo/shared'
import type { AccountListFilters, AccountSummary } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { LoadFailure } from '@/components/LoadFailure'
import { Paged } from '@/components/Paged'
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
  selectStyles,
} from '@/components/ui/index'
import { useSetAccountActive } from '@/hooks/mutations/useSetAccountActive'
import { usePlatformAccountsQuery } from '@/hooks/queries/usePlatformAccounts'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { pageQuery, readPage } from '@/lib/page-param'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 20
const SEARCH_DELAY_MS = 250
const FILTERS = ['search', 'status', 'from', 'to'] as const
type Filter = (typeof FILTERS)[number]

const STATUS_OPTIONS = [
  ['', 'Todas'],
  ['active', 'Ativas'],
  ['deactivated', 'Desativadas'],
] as const

/** `/admin/accounts`: the accounts of the platform, the newest first, found by the filters in the address (SPEC-014, SPEC-017). */
export function AccountsPage() {
  const [params, setParams] = useSearchParams()
  const typed = Object.fromEntries(FILTERS.map((key) => [key, params.get(key) ?? ''])) as Record<Filter, string>
  const checked = validate(accountListQuerySchema, typed)
  const filters: AccountListFilters = checked.success ? withoutPage(checked.data) : { search: '' }
  const accounts = usePlatformAccountsQuery({ ...filters, page: readPage(params), size: PAGE_SIZE }, checked.success)
  const setActive = useSetAccountActive()
  const wide = useMediaQuery('(min-width: 1024px)')
  const title = useRef<HTMLHeadingElement>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')

  const openPage = useCallback(
    (next: number, replace = false) => {
      // About an account that may not be on the next page
      dismissNotices()
      setError('')
      setParams((current) => withPage(current, next), { replace })
    },
    [setParams],
  )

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
  const action = (account: AccountSummary) => <AccountAction account={account} disabled={setActive.isPending} onChange={change} />

  return (
    <div className="space-y-4">
      <h1 ref={title} tabIndex={-1} className="text-xl font-semibold text-ink focus:outline-none">
        Contas
      </h1>
      {error ? <FormAlert>{error}</FormAlert> : null}
      {/* Always the same tree: the filters keep what is being typed while the list under them changes */}
      <Paged list={list ?? { total: 0, page: 1, size: PAGE_SIZE }} onPage={openPage}>
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <AccountFilters current={typed} invalid={checked.success ? {} : checked.fields} onChange={filterBy} searchField={searchField} />
          {checked.success && accounts.isPending && <p className="p-4 text-sm text-muted">Carregando...</p>}
          {accounts.isError && (
            <div className="p-4">
              <LoadFailure onRetry={() => void accounts.refetch()} />
            </div>
          )}
          {list?.total === 0 &&
            (filtered ? (
              <div className="space-y-3 p-4">
                <p className="text-sm text-muted">{PLATFORM_ADMIN_MESSAGES.noMatch}</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    filterBy({ search: '', status: '', from: '', to: '' })
                    // The button goes away with the empty list: the focus goes to where the next search starts
                    searchField.current?.focus()
                  }}
                >
                  Limpar filtros
                </Button>
              </div>
            ) : (
              <p className="p-4 text-sm text-muted">{PLATFORM_ADMIN_MESSAGES.noAccounts}</p>
            ))}
          {list && list.total > 0 && (
            <>
              {wide ? <AccountsTable accounts={list.accounts} action={action} /> : <AccountCards accounts={list.accounts} action={action} />}
              <p className="border-t border-line px-4 py-2 text-xs text-muted">{list.total === 1 ? '1 conta' : `${count.format(list.total)} contas`}</p>
            </>
          )}
        </div>
      </Paged>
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

function withPage(current: URLSearchParams, page: number) {
  const next = new URLSearchParams(current)
  next.delete('page')
  const query = pageQuery(page)
  if (query) next.set('page', String(page))
  return next
}

interface AccountFiltersProps {
  current: Record<Filter, string>
  invalid: Partial<Record<string, string>>
  onChange: (changes: Partial<Record<Filter, string>>, replace?: boolean) => void
  searchField: React.RefObject<HTMLInputElement>
}

function AccountFilters({ current, invalid, onChange, searchField }: Readonly<AccountFiltersProps>) {
  const [search, setSearch] = useState(current.search)
  const [period, setPeriod] = useState({ from: current.from, to: current.to })
  const [periodError, setPeriodError] = useState('')
  const [seen, setSeen] = useState(current)

  // "Limpar filtros" and the back button change the address under the fields: they follow it in the same render
  if (seen.search !== current.search || seen.from !== current.from || seen.to !== current.to) {
    setSeen(current)
    if (search.trim() !== current.search) setSearch(current.search)
    setPeriod({ from: current.from, to: current.to })
    setPeriodError('')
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
    <div className="flex flex-wrap items-start gap-3 border-b border-line p-4">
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
      <div className="space-y-1.5">
        <Label htmlFor="accounts-status">Situação</Label>
        <select
          id="accounts-status"
          value={current.status}
          aria-invalid={Boolean(invalid.status)}
          aria-describedby={invalid.status ? 'accounts-status-error' : undefined}
          onChange={(event) => onChange({ status: event.target.value })}
          className={selectStyles}
        >
          {/* Without it, a status of the address that is not valid would look like "Todas", which then could not be chosen */}
          {invalid.status ? (
            <option value={current.status} disabled hidden>
              Escolha
            </option>
          ) : null}
          {STATUS_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {message('accounts-status-error', invalid.status)}
      </div>
      <fieldset>
        <legend className="sr-only">Data de criação</legend>
        <div className="flex flex-wrap gap-3">
          {(['from', 'to'] as const).map((field) => (
            <div key={field} className="space-y-1.5">
              <Label htmlFor={`accounts-${field}`}>{field === 'from' ? 'Criada de' : 'até'}</Label>
              <Input
                id={`accounts-${field}`}
                type="date"
                value={period[field]}
                aria-invalid={Boolean(dateError)}
                aria-describedby={dateError ? 'accounts-period-error' : undefined}
                onChange={(event) => setPeriod({ ...period, [field]: event.target.value })}
              />
            </div>
          ))}
        </div>
        {dateError ? <div className="mt-1.5">{message('accounts-period-error', dateError)}</div> : null}
      </fieldset>
    </div>
  )
}

interface AccountsViewProps {
  accounts: AccountSummary[]
  action: (account: AccountSummary) => React.ReactNode
}

const dateOf = (instant: string) => formatDateBr(saoPauloParts(instant).date)
const lastAccess = (account: AccountSummary) => (account.lastAccessAt ? dateOf(account.lastAccessAt) : 'Nunca')
const count = new Intl.NumberFormat('pt-BR')

/** From 1024 px (AC-1). */
function AccountsTable({ accounts, action }: Readonly<AccountsViewProps>) {
  const head = 'whitespace-nowrap px-4 py-2 text-left font-medium'
  const number = 'px-4 py-3 text-right tabular-nums text-ink'
  return (
    // Beside an open menu, 1024 px may not fit every column: the table then scrolls inside the surface, not the page.
    // `relative` keeps in it the hidden title of the last column, which is absolute and would widen the page
    <div className="relative overflow-x-auto">
    <table aria-label="Contas" className="w-full text-sm">
        <thead className="bg-canvas text-xs font-medium text-muted">
          <tr>
            <th scope="col" className={head}>
              Conta
            </th>
            <th scope="col" className={head}>
              E-mail
            </th>
            <th scope="col" className={head}>
              Criada em
            </th>
            <th scope="col" className={head}>
              Situação
            </th>
            <th scope="col" className={cn(head, 'text-right')}>
              Pacientes
            </th>
            <th scope="col" className={cn(head, 'whitespace-normal text-right')}>
              Atendimentos no mês
            </th>
            <th scope="col" className={head}>
              Último acesso
            </th>
            <th scope="col" className={head}>
              <span className="sr-only">Ação</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {accounts.map((account) => (
            <tr key={account.id}>
              <th scope="row" className="break-words px-4 py-3 text-left font-medium text-ink">
                {account.name}
              </th>
              <td className="min-w-48 break-all px-4 py-3 text-muted">{account.email ?? 'Sem e-mail'}</td>
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-body">{dateOf(account.createdAt)}</td>
              <td className="px-4 py-3">
                <StatusBadge active={account.active} />
              </td>
              <td className={number}>{count.format(account.patients)}</td>
              <td className={number}>{count.format(account.appointmentsThisMonth)}</td>
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-body">{lastAccess(account)}</td>
              <td className="px-4 py-2 text-right">{action(account)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Below 1024 px, the same data in the order of the columns (AC-12). */
function AccountCards({ accounts, action }: Readonly<AccountsViewProps>) {
  return (
    <ul className="divide-y divide-line">
      {accounts.map((account) => (
        <li key={account.id} className="space-y-3 px-4 py-3 text-sm">
          <div className="min-w-0 space-y-1">
            <p className="break-words font-medium text-ink">{account.name}</p>
            <p className="break-all text-muted">{account.email ?? 'Sem e-mail'}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            <Detail term="Criada em">{dateOf(account.createdAt)}</Detail>
            <Detail term="Situação">
              <StatusBadge active={account.active} />
            </Detail>
            <Detail term="Pacientes">{count.format(account.patients)}</Detail>
            <Detail term="Atendimentos no mês">{count.format(account.appointmentsThisMonth)}</Detail>
            <Detail term="Último acesso">{lastAccess(account)}</Detail>
          </dl>
          {action(account)}
        </li>
      ))}
    </ul>
  )
}

function Detail({ term, children }: Readonly<{ term: string; children: React.ReactNode }>) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{term}</dt>
      <dd className="tabular-nums text-ink">{children}</dd>
    </div>
  )
}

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
  const confirmed = useRef(false)
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild onClick={() => (confirmed.current = false)}>
        <Button variant="outline" aria-label={`Desativar ${account.name}`} disabled={disabled}>
          Desativar
        </Button>
      </AlertDialogTrigger>
      {/* After confirming, the page puts the focus on the title; the dialog would take it back to the button */}
      <AlertDialogContent onCloseAutoFocus={(event) => confirmed.current && event.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{PLATFORM_ADMIN_MESSAGES.confirmDeactivate(account.name)}</AlertDialogTitle>
          <AlertDialogDescription>{PLATFORM_ADMIN_MESSAGES.deactivateEffect}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="outline">Cancelar</Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button
              variant="destructive"
              onClick={() => {
                confirmed.current = true
                onChange(account.id, false)
              }}
            >
              Desativar
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
