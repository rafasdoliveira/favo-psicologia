import { useParams } from 'react-router-dom'
import { BILLING_MESSAGES } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { useBilledAppointmentsQuery, useBillingSummaryQuery } from '@/hooks/queries/useBilling'
import { useListPosition } from '@/hooks/useListPosition'
import { BilledAppointments, Totals } from './parts'

/** `/patients/:id/finances`: the totals of all time and what is owed (SPEC-008, SPEC-022). */
export function PatientFinances() {
  const { id: patientId = '' } = useParams()
  const { position, openPage, openSize } = useListPosition()
  const summary = useBillingSummaryQuery({ patientId })
  const due = useBilledAppointmentsQuery({ patientId, situation: 'due', ...position })
  const retry = () => [summary, due].filter((query) => query.isError).forEach((query) => void query.refetch())

  return (
    <div className="space-y-8">
      <h2 className="sr-only">Financeiro</h2>
      {summary.isError && <LoadFailure onRetry={retry} />}
      {summary.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {summary.data && <Totals summary={summary.data} ofPatient />}
      <section aria-labelledby="due-title" className="space-y-3">
        <h3 id="due-title" className="text-lg font-bold text-ink">
          Pagamentos pendentes
        </h3>
        <BilledAppointments
          label="Pagamentos pendentes"
          billed={due}
          dueOfPatient
          failureShown={summary.isError}
          empty={BILLING_MESSAGES.nothingDue}
          position={position}
          onPage={openPage}
          onSize={openSize}
        />
      </section>
    </div>
  )
}
