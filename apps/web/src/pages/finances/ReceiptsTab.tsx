import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  formatAmount,
  formatDateBr,
  issuingNotice,
  monthName,
  RECEIPT_MESSAGES,
  RECEIPT_SITUATION_LABELS,
  RECEIPT_SITUATIONS,
  todayInSaoPaulo,
} from '@favo/shared'
import type { ReceiptList, ReceiptPayment, ReceiptSituation } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { Button, Label } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { useReceiptsQuery } from '@/hooks/queries/useReceipts'
import { useListPosition } from '@/hooks/useListPosition'
import { cn } from '@/lib/utils'
import { FISCAL_DATA } from '@/pages/account/paths'
import { PeriodPicker, readPeriod } from './period'
import { payerText } from './receipt-format'
import { ReceiptFileDialog } from './ReceiptFileDialog'
import { ReceiptPayerDialog } from './ReceiptPayerDialog'

const SITUATION_OPTIONS = [
  { value: '' as const, label: 'Todas' },
  ...RECEIPT_SITUATIONS.map((value: ReceiptSituation) => ({ value, label: RECEIPT_SITUATION_LABELS[value] })),
]

/** The tab "Recibos" of `/finances`: the payments of a period and where the receipt of each one stands (SPEC-029). */
export function ReceiptsTab() {
  const [params, setParams] = useSearchParams()
  const period = readPeriod(params)
  const { from, to } = period
  const situation = RECEIPT_SITUATIONS.find((option) => option === params.get('situation'))
  const { position, openPage, openSize } = useListPosition()
  const list = useReceiptsQuery({ from, to, situation, ...position })
  const situationField = useRef<HTMLButtonElement>(null)
  const [editing, setEditing] = useState<ReceiptPayment | null>(null)

  /** A change of filter goes back to the first page. */
  const go = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries({ page: null, ...changes })) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next)
  }
  const showEverySituation = () => {
    go({ situation: null })
    // The button goes away with the empty list
    situationField.current?.focus()
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-body">
        {issuingNotice(Number(from.slice(0, 4)), todayInSaoPaulo())}{' '}
        <Link to={FISCAL_DATA} className="text-link underline">
          Dados fiscais
        </Link>
      </p>
      {list.data?.waiting && <WaitingFile waiting={list.data.waiting} />}
      <PeriodPicker period={period} onChange={go} />
      {list.data && <Overview list={list.data} period={period} />}
      {list.isError && <LoadFailure onRetry={() => void list.refetch()} />}
      <DataTable
        label="Pagamentos do período"
        columns={COLUMNS}
        items={list.data?.receipts}
        idOf={(payment) => payment.appointmentId}
        // The failure is above, in place of the totals too
        query={{ isPending: list.isPending, isError: false, refetch: list.refetch }}
        filters={
          <div className="space-y-1.5 sm:w-48">
            <Label htmlFor="receipts-situation">Situação</Label>
            <Select
              triggerRef={situationField}
              id="receipts-situation"
              value={situation ?? ''}
              options={SITUATION_OPTIONS}
              onChange={(chosen) => go({ situation: chosen || null })}
            />
          </div>
        }
        empty={RECEIPT_MESSAGES.empty}
        noMatch={
          situation && { message: RECEIPT_MESSAGES.emptySituation, clearLabel: 'Mostrar todas as situações', onClear: showEverySituation }
        }
        action={{ title: 'CPF', of: (payment) => <PayerButton payment={payment} onOpen={() => setEditing(payment)} /> }}
        paging={{ list: list.data, position, loading: list.isPlaceholderData, onPage: openPage, onSize: openSize }}
      />
      {editing && <ReceiptPayerDialog payment={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function PayerButton({ payment, onOpen }: Readonly<{ payment: ReceiptPayment; onOpen: () => void }>) {
  if (payment.situation === 'issued') return null
  const label = payment.situation === 'ready' ? 'Corrigir CPF' : 'Completar CPF'
  return (
    <Button variant="outline" size="sm" aria-label={`${label} de ${payment.patientName}, ${formatDateBr(payment.paidOn)}`} onClick={onOpen}>
      {label}
    </Button>
  )
}

/** Without the way back to that file, the same payments could be imported twice (AC-21). */
function WaitingFile({ waiting }: Readonly<{ waiting: NonNullable<ReceiptList['waiting']> }>) {
  return (
    <div className="space-y-1 rounded-lg border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
      <Link to={`/finances/receipts/${waiting.id}`} className="font-medium underline">
        Falta importar na Receita
      </Link>
      <p>{RECEIPT_MESSAGES.waitingFile(waiting.receipts)}</p>
    </div>
  )
}

const TOTALS = [
  ['Prontos para emitir', 'ready'],
  ['Falta CPF', 'missing_cpf'],
  ['Emitidos', 'issued'],
] as const

interface OverviewProps {
  list: ReceiptList
  period: ReturnType<typeof readPeriod>
}

function Overview({ list: { totals }, period }: Readonly<OverviewProps>) {
  const payments = totals.ready.payments + totals.missing_cpf.payments + totals.issued.payments
  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-3">
        {TOTALS.map(([label, key]) => {
          const attention = key === 'missing_cpf' && totals[key].payments > 0
          return (
            <div key={key} className={cn('rounded-xl border p-4', attention ? 'border-warning/40 bg-warning-soft' : 'border-line bg-surface')}>
              <dt className={cn('text-xs', attention ? 'text-warning' : 'text-muted')}>{label}</dt>
              <dd className={cn('whitespace-nowrap text-lg font-semibold', attention ? 'text-warning' : 'text-ink')}>{formatAmount(totals[key].amount)}</dd>
              <dd className={cn('text-xs', attention ? 'text-warning' : 'text-muted')}>{RECEIPT_MESSAGES.payments(totals[key].payments)}</dd>
            </div>
          )
        })}
      </dl>
      {payments > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink">
            {RECEIPT_MESSAGES.payments(payments)} {period.custom ? 'no período' : `em ${monthName(period.from)}`}
          </h2>
          {totals.ready.payments > 0 && <ReceiptFileDialog period={{ from: period.from, to: period.to }} />}
        </div>
      )}
    </>
  )
}

const column = columnsOf<ReceiptPayment>()
const COLUMNS = [
  column.accessor((payment) => formatDateBr(payment.paidOn), {
    id: 'paidOn',
    header: 'Pago em',
    meta: { className: 'whitespace-nowrap tabular-nums' },
  }),
  column.accessor((payment) => (payment.payer ? `${payment.patientName}, pago por ${payerText(payment.payer)}` : payment.patientName), {
    id: 'patient',
    header: 'Paciente e quem paga',
    meta: { card: 'title', className: 'min-w-40 break-words' },
  }),
  column.accessor('situation', { header: 'Recibo', cell: (cell) => <SituationBadge situation={cell.getValue()} /> }),
  column.accessor((payment) => formatAmount(payment.amount), {
    id: 'amount',
    header: 'Valor',
    meta: { align: 'right', className: 'whitespace-nowrap' },
  }),
]

function SituationBadge({ situation }: Readonly<{ situation: ReceiptSituation }>) {
  const look = situation === 'missing_cpf' ? 'bg-warning-soft text-warning' : 'bg-subtle text-muted'
  return <span className={cn('whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium', look)}>{RECEIPT_SITUATION_LABELS[situation]}</span>
}
