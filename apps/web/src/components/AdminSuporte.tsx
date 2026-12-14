import { useState, useCallback, useMemo } from 'react'
import { MessageCircle, Reply, X } from 'lucide-react'
import {
  Button, Label, Textarea, Card, CardHeader, CardTitle, CardContent,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter,
} from '@/components/ui/index'
import { DataTable, createDropdownActionsColumn } from '@/components/ui/data-table'
import { useAdminSuporteQuery } from '@/hooks/queries/useAdminSuporteQuery'
import { useResponderSuporte } from '@/hooks/mutations/useResponderSuporte'
import { useFechaSuporte } from '@/hooks/mutations/useFechaSuporte'
import { formatarData } from '@/lib/utils'
import type { ColumnDef, CellContext } from '@tanstack/react-table'
import type { Suporte, StatusSuporte } from '@/types/suporte'

// ── Status badge ──────────────────────────────────────────────────────────────

const STATUS_CLASS: Record<StatusSuporte, string> = {
  aberto:     'bg-amber-50 text-amber-700 border-amber-200',
  respondido: 'bg-verde-claro text-verde-texto border-verde/20',
  fechado:    'bg-slate-100 text-slate-500 border-slate-200',
}

const STATUS_LABEL: Record<StatusSuporte, string> = {
  aberto:     'Aberto',
  respondido: 'Respondido',
  fechado:    'Fechado',
}

function StatusCell({ row }: Readonly<CellContext<Suporte, unknown>>) {
  const { status } = row.original
  return (
    <span className={`text-xs font-medium rounded-full px-2 py-0.5 border ${STATUS_CLASS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  )
}

function PsicologoCell({ row }: Readonly<CellContext<Suporte, unknown>>) {
  return <span className="text-sm font-medium text-slate-700">{row.original.psicologoNome ?? '—'}</span>
}

function AssuntoCell({ row }: Readonly<CellContext<Suporte, unknown>>) {
  return <span className="block truncate max-w-[220px] text-slate-700">{row.original.assunto}</span>
}

function DataCell({ row }: Readonly<CellContext<Suporte, unknown>>) {
  return <span className="text-slate-500 text-xs whitespace-nowrap">{formatarData(row.original.createdAt)}</span>
}

const BASE_COLUMNS: ColumnDef<Suporte>[] = [
  { id: 'psicologo', header: 'Psicólogo', cell: PsicologoCell },
  { id: 'assunto',   header: 'Assunto',   cell: AssuntoCell, accessorKey: 'assunto', enableSorting: true },
  { id: 'status',    header: 'Status',    cell: StatusCell,  accessorKey: 'status',  enableSorting: true },
  { id: 'data',      header: 'Data',      cell: DataCell,    accessorKey: 'createdAt', enableSorting: true },
]

// ── Respond dialog ────────────────────────────────────────────────────────────

interface RespondDialogProps {
  ticket: Suporte | null
  onClose: () => void
}

function RespondDialog({ ticket, onClose }: Readonly<RespondDialogProps>) {
  const [resposta, setResposta] = useState('')
  const [erro, setErro]         = useState('')
  const mutation = useResponderSuporte()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ticket) return
    setErro('')
    try {
      await mutation.mutateAsync({ id: ticket.id, resposta: resposta.trim() })
      setResposta('')
      onClose()
    } catch (err) {
      setErro((err as Error).message)
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) { setResposta(''); setErro(''); onClose() }
  }

  return (
    <Dialog open={!!ticket} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Responder relato</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {ticket && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-500 w-20 shrink-0">Psicólogo</span>
                <span className="text-slate-700">{ticket.psicologoNome}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-medium text-slate-500 w-20 shrink-0">Assunto</span>
                <span className="text-slate-700">{ticket.assunto}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-medium text-slate-500 w-20 shrink-0">Mensagem</span>
                <span className="text-slate-700 whitespace-pre-wrap">{ticket.mensagem}</span>
              </div>
            </div>
          )}

          <form id="form-resposta" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <Label>Sua resposta *</Label>
              <Textarea
                placeholder="Digite a resposta para o psicólogo..."
                value={resposta}
                onChange={e => setResposta(e.target.value)}
                required
                className="min-h-[120px]"
              />
            </div>
          </form>

          {erro && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {erro}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="form-resposta" disabled={mutation.isPending}>
            <Reply className="h-4 w-4" />
            {mutation.isPending ? 'Enviando...' : 'Enviar resposta'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AdminSuporte() {
  const [ticketAtivo, setTicketAtivo] = useState<Suporte | null>(null)
  const { data, isPending }           = useAdminSuporteQuery()
  const fechaMutation                 = useFechaSuporte()

  const tickets = data?.dados ?? []
  const abertos = tickets.filter(t => t.status === 'aberto').length

  const handleResponder = useCallback((t: Suporte) => setTicketAtivo(t), [])
  const handleFechar    = useCallback((t: Suporte) => { fechaMutation.mutate(t.id) }, [fechaMutation])

  const columns = useMemo<ColumnDef<Suporte>[]>(() => [
    ...BASE_COLUMNS,
    createDropdownActionsColumn<Suporte>(_t => [
      {
        label: 'Responder',
        icon: Reply,
        onClick: handleResponder,
        hidden: row => row.status === 'fechado',
      },
      {
        label: 'Fechar',
        icon: X,
        destructive: true,
        separator: true,
        onClick: handleFechar,
        hidden: row => row.status === 'fechado',
      },
    ]),
  ], [handleResponder, handleFechar])

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-verde" />
            <CardTitle>Relatos de suporte</CardTitle>
          </div>
          {abertos > 0 && (
            <span className="text-xs font-medium rounded-full px-2 py-0.5 border bg-amber-50 text-amber-700 border-amber-200">
              {abertos} {abertos === 1 ? 'aberto' : 'abertos'}
            </span>
          )}
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <DataTable
            columns={columns}
            data={tickets}
            isLoading={isPending}
            emptyMessage="Nenhum relato de suporte."
            emptyDescription="Os psicólogos ainda não enviaram nenhum relato."
            getRowId={row => row.id}
          />
        </CardContent>
      </Card>

      <RespondDialog ticket={ticketAtivo} onClose={() => setTicketAtivo(null)} />
    </>
  )
}
