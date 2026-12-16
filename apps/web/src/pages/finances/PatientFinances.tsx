import { useState } from 'react'
import { BILLING_MESSAGES } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { useBilledAppointmentsQuery, useBillingSummaryQuery } from '@/hooks/queries/useBilling'
import { BilledAppointments, Totals } from './parts'

/** "Financeiro" in the page of the patient: the totals of all time and what is owed (SPEC-008, AC-13 to AC-16). */
export function PatientFinances({ patientId }: Readonly<{ patientId: string }>) {
  const [page, setPage] = useState(1)
  const summary = useBillingSummaryQuery({ patientId })
  const due = useBilledAppointmentsQuery({ patientId, situation: 'due', page, size: 50 })
  const failed = [summary, due].filter((query) => query.isError)

  return (
    <section aria-labelledby="record-finances" className="space-y-3">
      <h2 id="record-finances" className="text-sm font-semibold text-slate-900">
        Financeiro
      </h2>
      {failed.length > 0 && <LoadFailure onRetry={() => failed.forEach((query) => void query.refetch())} />}
      {(summary.isPending || due.isPending) && <p className="text-sm text-slate-500">Carregando...</p>}
      {summary.data && <Totals summary={summary.data} />}
      {due.isSuccess && due.data.total === 0 && <p className="text-sm text-slate-500">{BILLING_MESSAGES.nothingDue}</p>}
      {due.data && due.data.total > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-slate-500">Pagamentos pendentes</h3>
          <BilledAppointments list={due.data} onPage={setPage} />
        </div>
      )}
    </section>
  )
}
