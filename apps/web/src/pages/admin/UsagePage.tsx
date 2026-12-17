import { usePlatformUsageQuery } from '@/hooks/queries/usePlatformUsage'
import { LoadFailure } from '@/components/LoadFailure'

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
      <h1 className="text-xl font-semibold text-ink">Uso</h1>
      {usage.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {/* Never a zero in place of what did not load: it would read as nobody using it */}
      {usage.isError && <LoadFailure onRetry={() => void usage.refetch()} />}
      {usage.data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Total label="Contas" value={usage.data.accounts} />
            <Total label="Contas ativas" value={usage.data.activeAccounts} />
          </dl>
          <section aria-labelledby="usage-months" className="space-y-2">
            <h2 id="usage-months" className="text-sm font-semibold text-ink">
              Atendimentos por mês
            </h2>
            {/* The surface goes around it: a table collapses its borders and would lose the rounded corners */}
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              <table aria-labelledby="usage-months" className="w-full text-sm">
                <thead className="bg-canvas text-xs font-medium text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-left font-medium">
                      Mês
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Atendimentos
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {usage.data.appointments.map((item, index) => (
                    <tr key={item.month}>
                      <th scope="row" className="px-4 py-2 text-left font-normal text-body">
                        {monthLabel(item.month)}
                        {index === 0 && <span className="text-muted"> (até agora)</span>}
                      </th>
                      <td className="px-4 py-2 text-right tabular-nums text-ink">{number.format(item.count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function Total({ label, value }: Readonly<{ label: string; value: number }>) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums text-ink">{number.format(value)}</dd>
    </div>
  )
}
