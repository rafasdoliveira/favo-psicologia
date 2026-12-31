import type { PlatformUsage } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { usePlatformUsageQuery } from '@/hooks/queries/usePlatformUsage'

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const number = new Intl.NumberFormat('pt-BR')

/** "dezembro de 2026" of `2026-12`. */
function monthLabel(month: string) {
  return monthName.format(new Date(`${month}-01T00:00:00Z`))
}

/** `/admin/usage`: totals of the whole platform, never by account (SPEC-016, ADR-023). */
export function UsagePage() {
  const usage = usePlatformUsageQuery()

  return (
    <div className="space-y-4">
      <h1 className="page-title">Uso</h1>
      {usage.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {/* Never a zero in place of what did not load: it would read as nobody using it */}
      {usage.isError && <LoadFailure onRetry={() => void usage.refetch()} />}
      {usage.data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Total label="Contas" value={usage.data.accounts} detail="criadas na plataforma" />
            <Total label="Contas ativas" value={usage.data.activeAccounts} detail={deactivated(usage.data.accounts - usage.data.activeAccounts)} />
          </dl>
          <section aria-labelledby="usage-months" className="space-y-2">
            <h2 id="usage-months" className="text-sm font-semibold text-ink">
              Atendimentos por mês
            </h2>
            <DataTable
              label="Atendimentos por mês"
              alwaysTable
              columns={COLUMNS}
              items={usage.data.appointments}
              idOf={(item) => item.month}
              // The page shows the failure and the loading, which are of the totals too
              query={{ isPending: false, isError: false, refetch: usage.refetch }}
              empty={null}
            />
          </section>
        </>
      )}
    </div>
  )
}

const column = columnsOf<PlatformUsage['appointments'][number]>()
const COLUMNS = [
  column.accessor('month', {
    header: 'Mês',
    meta: { card: 'title', className: 'font-normal text-body' },
    cell: (cell) => (
      <>
        {monthLabel(cell.getValue())}
        {/* The current month comes first */}
        {cell.row.index === 0 && (
          <>
            {' '}
            <span className="whitespace-nowrap text-muted">(até agora)</span>
          </>
        )}
      </>
    ),
  }),
  column.accessor((item) => number.format(item.count), { id: 'count', header: 'Atendimentos', meta: { align: 'right' } }),
]

function deactivated(count: number) {
  if (count === 0) return 'nenhuma desativada'
  return count === 1 ? '1 desativada' : `${number.format(count)} desativadas`
}

function Total({ label, value, detail }: Readonly<{ label: string; value: number; detail: string }>) {
  return (
    <div className="rounded-xl bg-canvas p-5">
      <dt className="text-base text-body">{label}</dt>
      <dd className="mt-1 text-3xl font-bold tabular-nums tracking-[-0.02em] text-ink">{number.format(value)}</dd>
      <dd className="mt-1 text-sm text-muted">{detail}</dd>
    </div>
  )
}
