import { useState, useMemo } from 'react'
import { RefreshCw, Loader2, ChevronDown, ChevronUp } from 'lucide-react'
import {
  Button, Input, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem, Card, CardContent, CardHeader, CardTitle,
} from '@/components/ui/index'
import { DataTable } from '@/components/ui/data-table'
import { TIPOS_REGISTRO, formatarData, formatarMoeda } from '@/lib/utils'
import { useAdminAtendimentosQuery } from '@/hooks/queries/useAdminAtendimentosQuery'
import { useAdminResumoQuery } from '@/hooks/queries/useAdminResumoQuery'
import { useUsuariosQuery } from '@/hooks/queries/useUsuariosQuery'
import type { ColumnDef, CellContext } from '@tanstack/react-table'
import type { FiltrosAdmin } from '@/lib/api'
import type { Atendimento, StatusPagamento } from '@/types/atendimento'

// ── Module-level cell renderers ───────────────────────────────────────────────

function PsicologoCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="block truncate text-slate-500 text-xs">{row.original.psicologoNome ?? '—'}</span>
}

function TipoCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="badge-tipo truncate block max-w-[100px]">{row.original.tipoRegistro}</span>
}

function PacienteCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="block truncate text-slate-700">{row.original.paciente}</span>
}

function DataCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="text-slate-500 text-xs whitespace-nowrap">{formatarData(row.original.data)}</span>
}

function DuracaoCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="text-slate-500 text-xs">{row.original.duracao}min</span>
}

function ValorCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="text-slate-700 text-xs font-medium whitespace-nowrap">{formatarMoeda(row.original.valor)}</span>
}

function StatusCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className={`badge-${row.original.statusPagamento as StatusPagamento}`}>{row.original.statusPagamento}</span>
}

// ── Column definitions (stable, no closure over component state) ──────────────

const ADMIN_COLUMNS: ColumnDef<Atendimento>[] = [
  { id: 'psicologo',       header: 'Psicólogo',       cell: PsicologoCell },
  { id: 'tipoRegistro',    header: 'Tipo',             cell: TipoCell },
  { id: 'paciente',        header: 'Paciente / Local', cell: PacienteCell, accessorKey: 'paciente', enableSorting: true },
  { id: 'data',            header: 'Data',             cell: DataCell,     accessorKey: 'data',     enableSorting: true },
  { id: 'duracao',         header: 'Dur.',             cell: DuracaoCell },
  { id: 'valor',           header: 'Valor',            cell: ValorCell,    accessorKey: 'valor',    enableSorting: true },
  { id: 'statusPagamento', header: 'Pagamento',        cell: StatusCell },
]

// ── Filtros ───────────────────────────────────────────────────────────────────

const filtrosVazios: FiltrosAdmin = {
  paciente: '', status: 'Todos', tipo: 'Todos', psicologoId: '', dataInicio: '', dataFim: '',
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AdminAtendimentos() {
  const [filtros, setFiltros] = useState<FiltrosAdmin>(filtrosVazios)
  const [mostrarPorPsicologo, setMostrarPorPsicologo] = useState(false)

  const { data: listaData, isPending, refetch } = useAdminAtendimentosQuery(filtros)
  const { data: resumoData }  = useAdminResumoQuery({
    psicologoId: filtros.psicologoId,
    dataInicio:  filtros.dataInicio,
    dataFim:     filtros.dataFim,
  })
  const { data: usuariosData } = useUsuariosQuery()

  const atendimentos  = listaData?.dados ?? []
  const global        = resumoData?.dados?.global      ?? { total: 0, recebido: 0, pendente: 0 }
  const porPsicologo  = resumoData?.dados?.porPsicologo ?? []
  const psicologos    = useMemo(
    () => (usuariosData?.dados ?? []).filter(u => u.role === 'psicologo'),
    [usuariosData]
  )

  const set = (k: keyof FiltrosAdmin) => (v: string) =>
    setFiltros(prev => ({ ...prev, [k]: v }))

  const limparFiltros = () => setFiltros(filtrosVazios)

  const temFiltroAtivo = !!(
    filtros.paciente || filtros.psicologoId ||
    (filtros.status && filtros.status !== 'Todos') ||
    (filtros.tipo   && filtros.tipo   !== 'Todos') ||
    filtros.dataInicio || filtros.dataFim
  )

  return (
    <div className="space-y-4">
      {/* Cards de resumo global */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total de atendimentos', value: global.total,                    cls: 'text-slate-900' },
          { label: 'Total recebido',         value: formatarMoeda(global.recebido),  cls: 'text-verde' },
          { label: 'Total pendente',         value: formatarMoeda(global.pendente),  cls: 'text-amber-600' },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="p-5">
              <p className="text-xs text-slate-500 mb-1">{s.label}</p>
              <p className={`text-2xl font-semibold ${s.cls}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Breakdown por psicólogo */}
      {porPsicologo.length > 1 && (
        <Card>
          <button
            className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            onClick={() => setMostrarPorPsicologo(v => !v)}
          >
            <span>Resumo por psicólogo</span>
            {mostrarPorPsicologo
              ? <ChevronUp   className="h-4 w-4 text-slate-400" />
              : <ChevronDown className="h-4 w-4 text-slate-400" />}
          </button>
          {mostrarPorPsicologo && (
            <div className="overflow-x-auto border-t border-slate-100">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="text-left text-xs font-medium text-slate-400 px-4 pb-2 pt-3">Psicólogo</th>
                    <th className="text-left text-xs font-medium text-slate-400 pb-2 pt-3 pr-4">Atendimentos</th>
                    <th className="text-left text-xs font-medium text-slate-400 pb-2 pt-3 pr-4">Recebido</th>
                    <th className="text-left text-xs font-medium text-slate-400 pb-2 pt-3 pr-4">Pendente</th>
                  </tr>
                </thead>
                <tbody>
                  {porPsicologo.map(p => (
                    <tr key={p.psicologoId} className="border-b border-slate-50 last:border-0">
                      <td className="py-2.5 px-4 text-slate-700 font-medium">{p.psicologoNome}</td>
                      <td className="py-2.5 pr-4 text-slate-500">{p.total}</td>
                      <td className="py-2.5 pr-4 text-verde font-medium">{formatarMoeda(p.recebido)}</td>
                      <td className="py-2.5 pr-4 text-amber-600 font-medium">{formatarMoeda(p.pendente)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Filtros + tabela */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Todos os atendimentos</CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <div className="flex flex-wrap gap-2 mb-5">
            <Input
              placeholder="Buscar paciente..."
              className="w-48 min-w-[120px]"
              value={filtros.paciente ?? ''}
              onChange={e => set('paciente')(e.target.value)}
            />

            {psicologos.length > 0 && (
              <Select value={filtros.psicologoId ?? ''} onValueChange={set('psicologoId')}>
                <SelectTrigger className="w-52"><SelectValue placeholder="Todos os psicólogos" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Todos os psicólogos</SelectItem>
                  {psicologos.map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={filtros.tipo ?? 'Todos'} onValueChange={set('tipo')}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Todos">Todos os tipos</SelectItem>
                {TIPOS_REGISTRO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={filtros.status ?? 'Todos'} onValueChange={set('status')}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(['Todos', 'Pago', 'Pendente', 'Cancelado'] as const).map(s => (
                  <SelectItem key={s} value={s}>{s === 'Todos' ? 'Todos os status' : s}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                className="w-36"
                value={filtros.dataInicio ?? ''}
                onChange={e => set('dataInicio')(e.target.value)}
                title="Data início"
              />
              <span className="text-slate-400 text-xs">até</span>
              <Input
                type="date"
                className="w-36"
                value={filtros.dataFim ?? ''}
                onChange={e => set('dataFim')(e.target.value)}
                title="Data fim"
              />
            </div>

            <div className="flex gap-2">
              {temFiltroAtivo && (
                <Button variant="ghost" size="sm" onClick={limparFiltros}>
                  Limpar
                </Button>
              )}
              <Button variant="outline" onClick={() => refetch()} disabled={isPending}>
                {isPending ? <Loader2 className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
                {isPending ? 'Atualizando...' : 'Atualizar'}
              </Button>
            </div>
          </div>

          <DataTable
            columns={ADMIN_COLUMNS}
            data={atendimentos}
            isLoading={isPending}
            emptyMessage="Nenhum atendimento encontrado."
            emptyDescription="Tente ajustar os filtros acima."
            getRowId={row => row.id}
          />
        </CardContent>
      </Card>
    </div>
  )
}
