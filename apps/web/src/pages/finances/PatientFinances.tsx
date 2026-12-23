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
  const retry = () => [summary, due].filter((query) => query.isError).forEach((query) => void query.refetch())
  // Without an answer there is a list only when she was paging through it, or when its failure is the only one to show
  const listed = due.data ? due.data.total > 0 : position.page > 1 || (due.isError && !summary.isError)
  // The list shows its own failure, when there is one and nothing else failed
  const failedAbove = summary.isError || (due.isError && !listed)

  return (
    <section aria-labelledby="record-finances" className="space-y-3">
      <h2 id="record-finances" className="text-sm font-semibold text-ink">
        Financeiro
      </h2>
      {due.data?.total === 0 && <p className="text-sm text-muted">{BILLING_MESSAGES.nothingDue}</p>}
      {failedAbove && <LoadFailure onRetry={retry} />}
      {(summary.isPending || (due.isPending && !listed)) && <p className="text-sm text-muted">Carregando...</p>}
      {summary.data && <Totals summary={summary.data} stacked />}
      {listed && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-muted">Pagamentos pendentes</h3>
          <BilledAppointments
            label="Pagamentos pendentes"
            billed={due}
            dueOfPatient
            failureShown={failedAbove}
            empty={BILLING_MESSAGES.nothingDue}
            position={position}
            onPage={openPage}
            onSize={openSize}
          />
        </div>
      )}
    </section>
  )
}
