import { useState, useEffect } from 'react'
import {
  DialogContent, DialogHeader, DialogTitle,
  DialogBody, DialogFooter, DialogClose,
  Button, Input, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/index'
import { TIPOS_REGISTRO, LABELS_PACIENTE, toDatetimeLocal } from '@/lib/utils'
import type { Atendimento, EditarAtendimentoInput, TipoRegistro, StatusPagamento } from '@/types/atendimento'

// ── Dialog de Confirmação de Deleção ─────────────────────────────────────────

interface DialogDeletarProps {
  atendimento: Atendimento | null
  onConfirmar: () => void
  loading: boolean
}

export function DialogDeletar({ atendimento, onConfirmar, loading }: DialogDeletarProps) {
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>🗑️ Excluir registro</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700 mb-4 leading-relaxed">
          Esta ação não pode ser desfeita. O registro será removido permanentemente.<br />
          O evento no Google Calendar <strong>não</strong> será excluído automaticamente.
        </div>
        <p className="text-sm text-slate-700">
          Deseja excluir o registro de{' '}
          <strong className="text-slate-900">{atendimento?.paciente ?? 'este registro'}</strong>?
        </p>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">Cancelar</Button>
        </DialogClose>
        <Button variant="destructive" onClick={onConfirmar} disabled={loading}>
          {loading ? 'Excluindo...' : 'Excluir'}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

// ── Dialog de Edição ──────────────────────────────────────────────────────────

interface DialogEditarProps {
  atendimento: Atendimento | null
  onSalvar: (dados: EditarAtendimentoInput) => void
  loading: boolean
}

interface FormState {
  tipoRegistro: TipoRegistro
  paciente: string
  data: string
  duracao: string
  statusPagamento: StatusPagamento
  valor: string
  observacoes: string
}

export function DialogEditar({ atendimento, onSalvar, loading }: DialogEditarProps) {
  const [form, setForm] = useState<FormState>({
    tipoRegistro: 'Atendimento',
    paciente: '',
    data: '',
    duracao: '50',
    statusPagamento: 'Pendente',
    valor: '',
    observacoes: '',
  })

  useEffect(() => {
    if (atendimento) {
      setForm({
        tipoRegistro: atendimento.tipoRegistro,
        paciente: atendimento.paciente,
        data: toDatetimeLocal(atendimento.data),
        duracao: String(atendimento.duracao),
        statusPagamento: atendimento.statusPagamento,
        valor: String(atendimento.valor),
        observacoes: atendimento.observacoes,
      })
    }
  }, [atendimento])

  const set = (k: keyof FormState) => (v: string) => setForm(f => ({ ...f, [k]: v }))
  const setE = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSalvar(form)
  }

  return (
    <DialogContent className="max-w-[560px]">
      <DialogHeader>
        <DialogTitle>✏️ Editar registro</DialogTitle>
      </DialogHeader>
      <form onSubmit={handleSubmit}>
        <DialogBody>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 space-y-1.5">
              <Label>Tipo de registro</Label>
              <Select value={form.tipoRegistro} onValueChange={set('tipoRegistro')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIPOS_REGISTRO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>{LABELS_PACIENTE[form.tipoRegistro] ?? 'Identificação'}</Label>
              <Input value={form.paciente} onChange={setE('paciente')} required />
            </div>
            <div className="space-y-1.5">
              <Label>Data e horário</Label>
              <Input type="datetime-local" value={form.data} onChange={setE('data')} required />
            </div>
            <div className="space-y-1.5">
              <Label>Duração</Label>
              <Select value={form.duracao} onValueChange={set('duracao')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['50', '60', '90', '120'].map(d => (
                    <SelectItem key={d} value={d}>{d} minutos</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status do pagamento</Label>
              <Select value={form.statusPagamento} onValueChange={set('statusPagamento')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['Pendente', 'Pago', 'Cancelado'] as StatusPagamento[]).map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Valor (R$)</Label>
              <Input type="number" step="0.01" value={form.valor} onChange={setE('valor')} />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>Observações</Label>
              <Input value={form.observacoes} onChange={setE('observacoes')} />
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" type="button">Cancelar</Button>
          </DialogClose>
          <Button type="submit" disabled={loading}>
            {loading ? 'Salvando...' : '💾 Salvar alterações'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
