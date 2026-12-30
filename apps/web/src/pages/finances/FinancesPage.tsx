import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BILLING_MESSAGES, SITUATION_LABELS, SITUATIONS } from '@favo/shared'
import type { Situation } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { PatientFilter } from '@/components/PatientPicker'
import { Label } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useBilledAppointmentsQuery, useBillingSummaryQuery } from '@/hooks/queries/useBilling'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { useFiscalDataQuery } from '@/hooks/queries/useReceipts'
import { useListPosition } from '@/hooks/useListPosition'
import { useTabParam } from '@/hooks/useTabParam'
import { BilledAppointments, Totals } from './parts'
import { PeriodPicker, readPeriod } from './period'
import { ReceiptsTab } from './ReceiptsTab'

const SITUATION_OPTIONS = [
  { value: '' as const, label: 'Todas' },
  ...SITUATIONS.map((value: Situation) => ({ value, label: SITUATION_LABELS[value] })),
]

const TABS = ['appointments', 'receipts'] as const

/** `/finances`: the appointments (SPEC-008) and, for who attends as an individual, the receipts (SPEC-029). */
export function FinancesPage() {
  const [tab, setTab] = useTabParam(TABS)
  const fiscalData = useFiscalDataQuery()
  // Not known, for a failure or because she did not say it yet: the receipts stay, and the API checks it again
  const hasReceipts = !fiscalData.isPending && fiscalData.data?.taxRegime !== 'company'
  if (tab === 'receipts' && fiscalData.isPending) return <p className="text-sm text-muted">Carregando...</p>
  return (
    <div className="space-y-4">
      <h1 id="finances-title" className="page-title">
        Financeiro
      </h1>
      {/* The list stays in its place when the tabs appear, so what she is doing in it is not lost */}
      <Tabs value={hasReceipts ? tab : 'appointments'} onValueChange={(next) => setTab(next as (typeof TABS)[number])}>
        {hasReceipts && (
          <TabsList aria-label="Financeiro">
            <TabsTrigger value="appointments">Atendimentos</TabsTrigger>
            <TabsTrigger value="receipts">Recibos</TabsTrigger>
          </TabsList>
        )}
        <TabsContent value="appointments" {...(!hasReceipts && { 'aria-labelledby': 'finances-title' })}>
          <Appointments />
        </TabsContent>
        <TabsContent value="receipts">
          <ReceiptsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

/** What was received, what is owed and what is still to come in a period (SPEC-008). */
function Appointments() {
  const [params, setParams] = useSearchParams()
  const period = readPeriod(params)
  const { from, to } = period
  const patientId = params.get('patientId') || null
  const situation = SITUATIONS.find((option) => option === params.get('situation'))
  const { position, openPage, openSize } = useListPosition()

  const summary = useBillingSummaryQuery({ from, to, patientId })
  const list = useBilledAppointmentsQuery({ from, to, patientId, situation, ...position })
  const patients = usePatientOptions('all')
  // A failure of the list alone is shown in it; with another one, a single notice above tries all again
  const failedAbove = summary.isError || patients.isError
  const retry = () => [summary, list, patients].filter((query) => query.isError).forEach((query) => void query.refetch())
  const situationField = useRef<HTMLButtonElement>(null)

  /** A change of filter goes back to the first page. */
  const go = (changes: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries({ page: null, ...changes })) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace })
  }
  const showEverySituation = () => {
    go({ situation: null })
    // The button goes away with the empty list
    situationField.current?.focus()
  }

  return (
    <div className="space-y-4">
      <PeriodPicker period={period} onChange={go} />

      <div className="space-y-1.5 sm:max-w-xs">
        <PatientFilter patients={patients} patientId={patientId} onChange={(chosen) => go({ patientId: chosen })} />
      </div>

      {failedAbove && <LoadFailure onRetry={retry} />}
      {summary.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {summary.data && (
        <div className="space-y-2">
          <Totals summary={summary.data} />
          <p className="text-sm text-muted">{BILLING_MESSAGES.appointments(summary.data.appointments)}</p>
          {summary.data.withoutFee > 0 && (
            <p className="text-sm text-muted">{BILLING_MESSAGES.withoutFee(summary.data.withoutFee)}</p>
          )}
        </div>
      )}
      {/* Always there: the filter in it is being used while the list changes */}
      <BilledAppointments
        label="Atendimentos do período"
        billed={list}
        failureShown={failedAbove}
        filters={
          <div className="space-y-1.5 sm:w-48">
            <Label htmlFor="finances-situation">Situação</Label>
            <Select
              triggerRef={situationField}
              id="finances-situation"
              value={situation ?? ''}
              options={SITUATION_OPTIONS}
              onChange={(chosen) => go({ situation: chosen || null })}
            />
          </div>
        }
        empty={BILLING_MESSAGES.empty}
        noMatch={
          situation && { message: BILLING_MESSAGES.emptySituation, clearLabel: 'Mostrar todas as situações', onClear: showEverySituation }
        }
        position={position}
        onPage={openPage}
        onSize={openSize}
      />
    </div>
  )
}
