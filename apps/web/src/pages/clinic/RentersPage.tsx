import { CLINIC_MESSAGES, formatPhone } from '@favo/shared'
import type { Renter } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { useRentersQuery } from '@/hooks/queries/useClinic'
import { Badge, EditLink } from './parts'

/** `/clinic/renters` (SPEC-033, AC-15 to AC-20). */
export function RentersPage() {
  const query = useRentersQuery()
  return (
    <DataTable
      label="Locatários"
      columns={COLUMNS}
      items={query.data?.renters}
      idOf={(renter) => renter.id}
      query={query}
      empty={CLINIC_MESSAGES.noRenters}
      action={{ title: 'Ação', of: (renter) => <EditLink to={`/clinic/renters/${renter.id}/edit`} name={renter.name} /> }}
    />
  )
}

const column = columnsOf<Renter>()
const COLUMNS = [
  column.accessor('name', { header: 'Nome', meta: { card: 'title', className: '[overflow-wrap:anywhere]' } }),
  column.accessor(({ crp }) => crp ?? '—', { id: 'crp', header: 'CRP', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor(({ phone }) => (phone ? formatPhone(phone) : '—'), { id: 'phone', header: 'Telefone', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  // The only one until a renter can be invited (SPEC-035)
  column.display({ id: 'access', header: 'Acesso', cell: () => <Badge>Só registro</Badge> }),
]
