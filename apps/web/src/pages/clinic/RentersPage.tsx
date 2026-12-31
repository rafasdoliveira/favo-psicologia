import { CLINIC_MESSAGES, formatPhone } from '@favo/shared'
import type { Renter } from '@favo/shared'
import { columnsOf, DataTable } from '@/components/ui/data-table'
import { useRentersQuery } from '@/hooks/queries/useClinic'
import { Badge, EditLink, isInviteOver } from './parts'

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

/** If the person sees the own rentals (SPEC-035, AC-27, AC-31). */
const ACCESS: Record<Renter['access'], string> = { record: 'Só registro', invited: 'Convite enviado', linked: 'Vê as próprias locações' }

const column = columnsOf<Renter>()
const COLUMNS = [
  column.accessor('name', { header: 'Nome', meta: { card: 'title', className: '[overflow-wrap:anywhere]' } }),
  column.accessor(({ crp }) => crp ?? '—', { id: 'crp', header: 'CRP', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor(({ phone }) => (phone ? formatPhone(phone) : '—'), { id: 'phone', header: 'Telefone', meta: { className: 'whitespace-nowrap tabular-nums' } }),
  column.accessor((renter) => (isInviteOver(renter) ? 'Convite vencido' : ACCESS[renter.access]), { id: 'access', header: 'Acesso', cell: (cell) => <Badge>{cell.getValue()}</Badge> }),
]
