import { BILLING_MESSAGES } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { useBilledAppointmentsQuery, useBillingSummaryQuery } from '@/hooks/queries/useBilling'
import { useListPosition } from '@/hooks/useListPosition'
import { BilledAppointments, Totals } from './parts'

/** "Financeiro" in the page of the patient: the totals of all time and what is owed (SPEC-008, AC-13 to AC-16). */
export function PatientFinances({ patientId }: Readonly<{ patientId: string }>) {
  const { position, openPage, openSize } = useListPosition()
  const summary = useBillingSummaryQuery({ patientId })
  const due = useBilledAppointmentsQuery({ patientId, situation: 'due', ...position })
  const failed = [summary, due].filter((query) => query.isError)

  return (
    <section aria-labelledby="record-finances" className="space-y-3">
      <h2 id="record-finances" className="text-sm font-semibold text-ink">
        Financeiro
      </h2>
      {due.isSuccess && due.data.total === 0 && <p className="text-sm text-muted">{BILLING_MESSAGES.nothingDue}</p>}
      {failed.length > 0 && <LoadFailure onRetry={() => failed.forEach((query) => void query.refetch())} />}
      {(summary.isPending || due.isPending) && <p className="text-sm text-muted">Carregando...</p>}
      {summary.data && <Totals summary={summary.data} />}
      {due.data && due.data.total > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-muted">Pagamentos pendentes</h3>
          <BilledAppointments list={due.data} position={position} loading={due.isPlaceholderData} onPage={openPage} onSize={openSize} />
        </div>
      )}
    </section>
  )
}
