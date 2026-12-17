import { useCallback, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AUTH_MESSAGES, formatDateBr, PLATFORM_ADMIN_MESSAGES, saoPauloParts } from '@favo/shared'
import type { AccountSummary } from '@favo/shared'
import { FormAlert, Notice } from '@/components/auth/AuthLayout'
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
} from '@/components/ui/index'
import { useSetAccountActive } from '@/hooks/mutations/useSetAccountActive'
import { usePlatformAccountsQuery } from '@/hooks/queries/usePlatformAccounts'
import { pageQuery, readPage } from '@/lib/page-param'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 20

/** `/admin/accounts`: every account of the platform, the newest first (SPEC-014). */
export function AccountsPage() {
  const [params, setParams] = useSearchParams()
  const accounts = usePlatformAccountsQuery({ page: readPage(params), size: PAGE_SIZE })
  const setActive = useSetAccountActive()
  const title = useRef<HTMLHeadingElement>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const openPage = useCallback(
    (next: number, replace = false) => {
      // About an account that may not be on the next page
      setNotice('')
      setError('')
      setParams(pageQuery(next), { replace })
    },
    [setParams],
  )

  const change = (id: string, active: boolean) => {
    setNotice('')
    setError('')
    setActive.mutate(
      { id, active },
      {
        onSuccess: () => setNotice(active ? PLATFORM_ADMIN_MESSAGES.reactivated : PLATFORM_ADMIN_MESSAGES.deactivated),
        onError: () => setError(AUTH_MESSAGES.unexpected),
        // The button that had the focus was disabled, and may have given place to the other one
        onSettled: () => title.current?.focus(),
      },
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 ref={title} tabIndex={-1} className="text-lg font-semibold text-slate-900 focus:outline-none">
        Contas
      </h1>
      {notice && <Notice>{notice}</Notice>}
      {error && <FormAlert>{error}</FormAlert>}
      {accounts.isPending && <p className="text-sm text-slate-500">Carregando...</p>}
      {accounts.isError && <LoadFailure onRetry={() => void accounts.refetch()} />}
      {accounts.data?.total === 0 && <p className="text-sm text-slate-500">{PLATFORM_ADMIN_MESSAGES.noAccounts}</p>}
      {accounts.data && accounts.data.total > 0 && (
        <Paged list={accounts.data} onPage={openPage}>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
            {accounts.data.accounts.map((account) => (
              <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <AccountItem account={account} />
                {account.active ? (
                  <Deactivate account={account} disabled={setActive.isPending} onConfirm={() => change(account.id, false)} />
                ) : (
                  <Button
                    variant="outline"
                    aria-label={`Reativar ${account.name}`}
                    disabled={setActive.isPending}
                    onClick={() => change(account.id, true)}
                  >
                    Reativar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Paged>
      )}
    </div>
  )
}

function AccountItem({ account }: Readonly<{ account: AccountSummary }>) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words font-medium text-slate-900">{account.name}</span>
        <span
          className={cn(
            'rounded px-1.5 py-0.5 text-xs font-medium',
            account.active ? 'bg-verde-claro text-verde-texto' : 'bg-slate-100 text-slate-600',
          )}
        >
          {account.active ? 'Ativa' : 'Desativada'}
        </span>
      </p>
      <p className="break-all text-slate-600">{account.email}</p>
      <p className="text-xs text-slate-500">Criada em {formatDateBr(saoPauloParts(account.createdAt).date)}</p>
    </div>
  )
}

interface DeactivateProps {
  account: AccountSummary
  disabled: boolean
  onConfirm: () => void
}

function Deactivate({ account, disabled, onConfirm }: Readonly<DeactivateProps>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" aria-label={`Desativar ${account.name}`} disabled={disabled}>
          Desativar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{PLATFORM_ADMIN_MESSAGES.confirmDeactivate(account.name)}</AlertDialogTitle>
          <AlertDialogDescription>{PLATFORM_ADMIN_MESSAGES.deactivateEffect}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="outline">Cancelar</Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button variant="destructive" onClick={onConfirm}>
              Desativar
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
