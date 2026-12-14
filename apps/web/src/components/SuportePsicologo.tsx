import { useState } from 'react'
import { MessageCircle, Send, ChevronDown, ChevronUp } from 'lucide-react'
import {
  Button, Input, Label, Textarea, Card, CardHeader, CardTitle, CardContent,
} from '@/components/ui/index'
import { useEnviarSuporte } from '@/hooks/mutations/useEnviarSuporte'
import { useSuporteQuery } from '@/hooks/queries/useSuporteQuery'
import { formatarData } from '@/lib/utils'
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

function StatusBadge({ status }: Readonly<{ status: StatusSuporte }>) {
  return (
    <span className={`text-xs font-medium rounded-full px-2 py-0.5 border ${STATUS_CLASS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  )
}

// ── Ticket card ───────────────────────────────────────────────────────────────

interface TicketCardProps { ticket: Suporte }

function TicketCard({ ticket }: Readonly<TicketCardProps>) {
  const [aberto, setAberto] = useState(false)

  return (
    <Card>
      <button
        type="button"
        className="w-full flex items-start justify-between gap-3 p-4 text-left hover:bg-slate-50 transition-colors rounded-xl"
        onClick={() => setAberto(v => !v)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-slate-800 truncate">{ticket.assunto}</span>
            <StatusBadge status={ticket.status} />
          </div>
          <p className="text-xs text-slate-400 mt-0.5">{formatarData(ticket.createdAt)}</p>
        </div>
        {aberto
          ? <ChevronUp className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
          : <ChevronDown className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />}
      </button>

      {aberto && (
        <div className="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3">
          <div>
            <p className="text-xs font-medium text-slate-400 mb-1">Seu relato</p>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">{ticket.mensagem}</p>
          </div>

          {ticket.resposta && (
            <div className="rounded-lg bg-verde-claro border border-verde/20 p-3">
              <p className="text-xs font-medium text-verde-texto mb-1">Resposta do suporte</p>
              <p className="text-sm text-verde-texto whitespace-pre-wrap">{ticket.resposta}</p>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export function SuportePsicologo() {
  const [assunto, setAssunto]   = useState('')
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro]         = useState('')

  const enviarMutation = useEnviarSuporte()
  const { data }       = useSuporteQuery()
  const tickets        = data?.dados ?? []

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErro('')
    try {
      await enviarMutation.mutateAsync({ assunto: assunto.trim(), mensagem: mensagem.trim() })
      setAssunto('')
      setMensagem('')
    } catch (err) {
      setErro((err as Error).message)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-verde" />
            <CardTitle>Enviar relato ao suporte</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Assunto *</Label>
              <Input
                placeholder="Descreva brevemente o assunto..."
                value={assunto}
                onChange={e => setAssunto(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Mensagem *</Label>
              <Textarea
                placeholder="Descreva com detalhes o que você gostaria de relatar..."
                value={mensagem}
                onChange={e => setMensagem(e.target.value)}
                required
                className="min-h-[120px]"
              />
            </div>

            {erro && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {erro}
              </p>
            )}

            <Button type="submit" disabled={enviarMutation.isPending} className="w-full sm:w-auto">
              <Send className="h-4 w-4" />
              {enviarMutation.isPending ? 'Enviando...' : 'Enviar relato'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {tickets.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-slate-500">Seus relatos anteriores</p>
          {tickets.map(t => <TicketCard key={t.id} ticket={t} />)}
        </div>
      )}
    </div>
  )
}
