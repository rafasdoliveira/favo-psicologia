import { useSearchParams } from 'react-router-dom'
import { periodText, RENTAL_MESSAGES } from '@favo/shared'
import type { RentalSummary } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { useRentalMonthQuery } from '@/hooks/queries/useRentals'
import { useFilters } from '@/hooks/useFilters'
import { useListPosition } from '@/hooks/useListPosition'
import { SituationBadge, Total, TOTALS_LIST } from '@/pages/finances/parts'
import { MonthArrows, periodTitle, readPeriod } from '@/pages/finances/period'
import { feeText, shortDay } from '@/pages/schedule/format'
import { PartHeading } from './parts'

function useMonth() {
  const [params] = useSearchParams()
  return readPeriod(new URLSearchParams({ month: params.get('month') ?? '' }))
}

export function PaymentsHeading() {
  const period = useMonth()
  const filter = useFilters()
  return (
    <PartHeading title={periodTitle(period, true)} live>
      <MonthArrows period={period} onChange={filter} />
    </PartHeading>
  )
}

const TOTALS = [
  { label: 'Recebido', key: 'received' },
  { label: 'Pendente', key: 'due' },
  { label: 'A realizar', key: 'upcoming' },
] as const

/** `/clinic/payments`: what the rentals of a month bring (SPEC-034, AC-29 to AC-31). */
export function PaymentsPage() {
  const { month } = useMonth()
  const { position, openPage, openSize } = useListPosition()
  const query = useRentalMonthQuery({ month, ...position })
  const { data } = query
  return (
    <>
      {data && (
        <dl className={TOTALS_LIST}>
          {TOTALS.map(({ label, key }) => (
            <Total key={key} label={label} amount={data[key]} count={RENTAL_MESSAGES.count(data.counts[key])} attention={key === 'due'} />
          ))}
        </dl>
      )}
      <DataTable
        label="Locações do mês"
        columns={COLUMNS}
        items={data?.rentals}
        idOf={(rental) => rental.id}
        query={query}
        empty={RENTAL_MESSAGES.noneInMonth}
        linkTo={(rental) => `/clinic/rentals/${rental.id}`}
        linkName={(rental) => `${whenOf(rental)}, ${rental.renterName}`}
        opensDrawer
        paging={{ list: data, position, loading: query.isPlaceholderData, onPage: openPage, onSize: openSize }}
      />
    </>
  )
}

/** "30/12, 18:00 às 20:00". */
const whenOf = (rental: RentalSummary) => `${shortDay(rental.start)}, ${periodText(rental)}`

const column = columnsOf<RentalSummary>()
const COLUMNS = [
  column.accessor(whenOf, { id: 'when', header: 'Quando', meta: { card: 'title', className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor('renterName', { header: 'Locatário', meta: { card: 'plain', className: '[overflow-wrap:anywhere]' } }),
  column.accessor('roomName', { header: 'Sala', meta: { card: 'plain', className: '[overflow-wrap:anywhere]' } }),
  column.accessor('situation', { header: 'Situação', meta: { card: 'plain' }, cell: (cell) => <SituationBadge situation={cell.getValue()} /> }),
  column.accessor(({ amount }) => feeText(amount), { id: 'amount', header: 'Valor', meta: { align: 'right', card: 'plain', className: 'whitespace-nowrap' } }),
]
