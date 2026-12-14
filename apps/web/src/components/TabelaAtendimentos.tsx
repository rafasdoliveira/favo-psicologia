import { useState, useMemo, useCallback } from 'react'
import { RefreshCw, Loader2, CheckCircle2, Pencil, Trash2 } from 'lucide-react'
import {
  Dialog, Button, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Card, CardContent,
} from '@/components/ui/index'
import { DataTable, createSelectColumn, createIconActionsColumn } from '@/components/ui/data-table'
import { DialogDeletar, DialogEditar } from '@/components/Dialogs'
import { TIPOS_REGISTRO, formatarData, formatarMoeda } from '@/lib/utils'
import { useAtendimentosQuery } from '@/hooks/queries/useAtendimentosQuery'
import { useResumoQuery } from '@/hooks/queries/useResumoQuery'
import { useEditarAtendimento } from '@/hooks/mutations/useEditarAtendimento'
import { useDeletarAtendimento } from '@/hooks/mutations/useDeletarAtendimento'
import { useAtualizarStatus } from '@/hooks/mutations/useAtualizarStatus'
import { useAuth } from '@/contexts/AuthContext'
import type { ColumnDef, CellContext } from '@tanstack/react-table'
import type { Atendimento, FiltrosAtendimento, EditarAtendimentoInput, StatusPagamento } from '@/types/atendimento'

// ── Module-level cell renderers (avoids component-in-component warnings) ─────

function TipoCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="badge-tipo truncate block max-w-[110px]">{row.original.tipoRegistro}</span>
}

function PacienteCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="block truncate text-slate-700">{row.original.paciente}</span>
}

function PsicologoCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className="block truncate text-slate-500 text-xs">{row.original.psicologoNome ?? '—'}</span>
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

function StatusPagamentoCell({ row }: Readonly<CellContext<Atendimento, unknown>>) {
  return <span className={`badge-${row.original.statusPagamento as StatusPagamento}`}>{row.original.statusPagamento}</span>
}

// ── Component ─────────────────────────────────────────────────────────────────

interface DialogState<T> { aberto: boolean; item: T | null }

export function TabelaAtendimentos() {
  const { isAdmin } = useAuth()
  const [filtros, setFiltros] = useState<FiltrosAtendimento>({ paciente: '', status: 'Todos', tipo: 'Todos' })
  const [dialogDeletar, setDialogDeletar] = useState<DialogState<Atendimento>>({ aberto: false, item: null })
  const [dialogEditar, setDialogEditar]   = useState<DialogState<Atendimento>>({ aberto: false, item: null })

  const { data: listaData, isPending: loadingLista, refetch } = useAtendimentosQuery(filtros)
  const { data: resumoData } = useResumoQuery()

  const atendimentos = listaData?.dados ?? []
  const resumo       = resumoData?.dados ?? { total: 0, recebido: 0, pendente: 0 }

  const editarMutation          = useEditarAtendimento()
  const deletarMutation         = useDeletarAtendimento()
  const atualizarStatusMutation = useAtualizarStatus()

  const setFiltro = (k: keyof FiltrosAtendimento) => (v: string) =>
    setFiltros(prev => ({ ...prev, [k]: v }))

  const handleDeletar = async () => {
    if (!dialogDeletar.item) return
    await deletarMutation.mutateAsync(dialogDeletar.item.id)
    setDialogDeletar({ aberto: false, item: null })
  }

  const handleEditar = async (dados: EditarAtendimentoInput) => {
    if (!dialogEditar.item) return
    await editarMutation.mutateAsync({ id: dialogEditar.item.id, dados })
    setDialogEditar({ aberto: false, item: null })
  }

  const handleMarcarPago = useCallback((id: string) =>
    atualizarStatusMutation.mutate({ id, statusPagamento: 'Pago' })
  , [atualizarStatusMutation])

  const columns = useMemo<ColumnDef<Atendimento>[]>(() => {
    const cols: ColumnDef<Atendimento>[] = [
      createSelectColumn<Atendimento>(),
      { id: 'tipoRegistro', header: 'Tipo', cell: TipoCell },
      { id: 'paciente', accessorKey: 'paciente', header: 'Paciente / Local', enableSorting: true, cell: PacienteCell },
    ]

    if (isAdmin) {
      cols.push({ id: 'psicologo', header: 'Psicólogo', cell: PsicologoCell })
    }

    cols.push(
      { id: 'data', accessorKey: 'data', header: 'Data', enableSorting: true, cell: DataCell },
      { id: 'duracao', header: 'Dur.', cell: DuracaoCell },
      { id: 'valor', accessorKey: 'valor', header: 'Valor', enableSorting: true, cell: ValorCell },
      { id: 'statusPagamento', header: 'Pagamento', cell: StatusPagamentoCell },
      createIconActionsColumn<Atendimento>(() => [
        {
          icon: CheckCircle2,
          label: 'Pago',
          className: 'border-verde/20 bg-verde-claro text-verde-texto hover:bg-verde/10',
          hidden: row => row.statusPagamento === 'Pago',
          onClick: row => handleMarcarPago(row.id),
        },
        {
          icon: Pencil,
          label: 'Editar',
          className: 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100',
          onClick: row => setDialogEditar({ aberto: true, item: row }),
        },
        {
          icon: Trash2,
          label: 'Excluir',
          className: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
          onClick: row => setDialogDeletar({ aberto: true, item: row }),
        },
      ])
    )

    return cols
  }, [isAdmin, handleMarcarPago])

  return (
    <>
      <div className="grid grid-cols-3 gap-4 mb-5">
        {[
          { label: 'Atendimentos no mês', value: resumo.total,                   cls: 'text-slate-900' },
          { label: 'Recebido',             value: formatarMoeda(resumo.recebido), cls: 'text-verde' },
          { label: 'Pendente',             value: formatarMoeda(resumo.pendente), cls: 'text-amber-600' },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="p-5">
              <p className="text-xs text-slate-500 mb-1">{s.label}</p>
              <p className={`text-2xl font-semibold ${s.cls}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="p-5">
          <div className="flex flex-wrap gap-2 mb-5">
            <Input
              placeholder="Buscar paciente..."
              className="flex-1 min-w-[160px]"
              value={filtros.paciente ?? ''}
              onChange={e => setFiltros(prev => ({ ...prev, paciente: e.target.value }))}
            />
            <Select value={filtros.tipo ?? 'Todos'} onValueChange={setFiltro('tipo')}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Todos">Todos os tipos</SelectItem>
                {TIPOS_REGISTRO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filtros.status ?? 'Todos'} onValueChange={setFiltro('status')}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(['Todos', 'Pago', 'Pendente', 'Cancelado'] as const).map(s => (
                  <SelectItem key={s} value={s}>{s === 'Todos' ? 'Todos os status' : s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => refetch()} disabled={loadingLista}>
              {loadingLista ? <Loader2 className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
              {loadingLista ? 'Atualizando...' : 'Atualizar'}
            </Button>
          </div>

          <DataTable
            columns={columns}
            data={atendimentos}
            isLoading={loadingLista}
            emptyMessage="Nenhum atendimento encontrado."
            getRowId={row => row.id}
          />
        </CardContent>
      </Card>

      <Dialog open={dialogDeletar.aberto} onOpenChange={o => setDialogDeletar(d => ({ ...d, aberto: o }))}>
        <DialogDeletar
          atendimento={dialogDeletar.item}
          onConfirmar={handleDeletar}
          loading={deletarMutation.isPending}
        />
      </Dialog>

      <Dialog open={dialogEditar.aberto} onOpenChange={o => setDialogEditar(d => ({ ...d, aberto: o }))}>
        <DialogEditar
          atendimento={dialogEditar.item}
          onSalvar={handleEditar}
          loading={editarMutation.isPending}
        />
      </Dialog>
    </>
  )
}
