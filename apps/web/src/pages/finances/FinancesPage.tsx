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
import { useFilters } from '@/hooks/useFilters'
import { useListPosition } from '@/hooks/useListPosition'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { useTabParam } from '@/hooks/useTabParam'
import { BilledAppointments, Totals } from './parts'
import { CustomPeriod, MonthArrows, periodTitle, readPeriod } from './period'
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
  const wide = useWideScreen()
  const [params] = useSearchParams()
  const go = useFilters()
  const period = readPeriod(params)
  const custom = <CustomPeriod period={period} onChange={go} of={tab === 'receipts' ? 'pagamentos' : 'atendimentos'} className="w-full lg:w-auto" />
  if (tab === 'receipts' && fiscalData.isPending) return <p className="text-sm text-muted">Carregando...</p>
  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 id="finances-title" aria-live="polite" className="page-title min-w-0">
          {periodTitle(period, wide)}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <MonthArrows period={period} onChange={go} />
          {wide && custom}
        </div>
      </div>
      {/* The list stays in its place when the tabs appear, so what she is doing in it is not lost */}
      <Tabs value={hasReceipts ? tab : 'appointments'} onValueChange={(next) => setTab(next as (typeof TABS)[number])}>
        {hasReceipts && (
          <TabsList aria-label="Financeiro">
            <TabsTrigger value="appointments">Atendimentos</TabsTrigger>
            <TabsTrigger value="receipts">Recibos</TabsTrigger>
          </TabsList>
        )}
        {!wide && <div className="mt-5">{custom}</div>}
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
  const [params] = useSearchParams()
  const go = useFilters()
  const period = readPeriod(params)
  const { from, to } = period
  const patientId = params.get('patientId') || null
  const situation = SITUATIONS.find((option) => option === params.get('situation'))
  const { position, openPage, openSize } = useListPosition()

  const summary = useBillingSummaryQuery({ from, to, patientId })
  const list = useBilledAppointmentsQuery({ from, to, patientId, situation, order: 'newest', ...position })
  const patients = usePatientOptions('all')
  // A failure of the list alone is shown in it; with another one, a single notice above tries all again
  const failedAbove = summary.isError || patients.isError
  const retry = () => [summary, list, patients].filter((query) => query.isError).forEach((query) => void query.refetch())
  const situationField = useRef<HTMLButtonElement>(null)

  const showEverySituation = () => {
    go({ situation: null })
    // The button goes away with the empty list
    situationField.current?.focus()
  }

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="space-y-1.5 sm:max-w-xs">
        <PatientFilter patients={patients} patientId={patientId} onChange={(chosen) => go({ patientId: chosen })} />
      </div>

      {failedAbove && <LoadFailure onRetry={retry} />}
      {summary.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {summary.data && (
        <div className="space-y-3">
          <Totals summary={summary.data} />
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
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-lg font-bold text-ink">{list.data?.total ? BILLING_MESSAGES.inPeriod(list.data.total) : 'Atendimentos no período'}</h2>
            <div className="w-full space-y-1.5 sm:w-56">
              <Label htmlFor="finances-situation">Situação</Label>
              <Select
                triggerRef={situationField}
                id="finances-situation"
                value={situation ?? ''}
                options={SITUATION_OPTIONS}
                onChange={(chosen) => go({ situation: chosen || null })}
              />
            </div>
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
