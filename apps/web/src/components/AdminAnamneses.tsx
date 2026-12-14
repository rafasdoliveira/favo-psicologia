import { useState } from 'react'
import { FileText, Loader2, CalendarCheck, ChevronLeft, Search, X } from 'lucide-react'
import {
  Button, Input, Label, Card, CardHeader, CardTitle, CardContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/index'
import { useAdminAnamnesesQuery } from '@/hooks/queries/useAdminAnamnesesQuery'
import { useUsuariosQuery } from '@/hooks/queries/useUsuariosQuery'
import { TEMPLATE_INFANTOJUVENIL } from '@/types/anamnese'
import type { Anamnese } from '@/types/anamnese'
import type { FiltrosAdminAnamnese } from '@/hooks/queries/useAdminAnamnesesQuery'
import { cn } from '@/lib/utils'

// ── Visualização completa (somente leitura) ───────────────────────────────────

function AnamneseViewAdmin({
  anamnese,
  onVoltar,
}: Readonly<{ anamnese: Anamnese; onVoltar: () => void }>) {
  const nome = anamnese.respostas.nome_paciente || 'Paciente'
  const dataEntrevista = anamnese.respostas.data_entrevista
    ? new Date(anamnese.respostas.data_entrevista + 'T00:00:00').toLocaleDateString('pt-BR')
    : new Date(anamnese.createdAt).toLocaleDateString('pt-BR')

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{nome}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Anamnese Infantojuvenil · {dataEntrevista}
          </p>
          {anamnese.psicologoNome && (
            <p className="text-xs text-slate-500 mt-0.5">
              Psicólogo(a): <span className="font-medium">{anamnese.psicologoNome}</span>
            </p>
          )}
          {anamnese.atendimentoId && (
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              <CalendarCheck className="h-3 w-3" />
              Atendimento vinculado
            </span>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={onVoltar}>
          <ChevronLeft className="h-4 w-4 mr-1" />
          Voltar
        </Button>
      </div>

      {TEMPLATE_INFANTOJUVENIL.map(secao => {
        const respondidas = secao.perguntas.filter(p => anamnese.respostas[p.id])
        if (respondidas.length === 0) return null
        return (
          <Card key={secao.id}>
            <CardHeader>
              <CardTitle>{secao.titulo}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3.5">
                {respondidas.map(pergunta => (
                  <div key={pergunta.id}>
                    <p className="text-xs font-medium text-slate-500">{pergunta.label}</p>
                    <p className="text-sm text-slate-800 mt-0.5 whitespace-pre-wrap">
                      {anamnese.respostas[pergunta.id]}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

// ── Lista com filtros ─────────────────────────────────────────────────────────

const FILTROS_VAZIOS: FiltrosAdminAnamnese = { psicologoId: '', paciente: '' }

export function AdminAnamneses() {
  const [filtros, setFiltros] = useState<FiltrosAdminAnamnese>(FILTROS_VAZIOS)
  const [buscaInput, setBuscaInput] = useState('')
  const [visualizando, setVisualizando] = useState<Anamnese | null>(null)

  const { data, isLoading } = useAdminAnamnesesQuery({
    psicologoId: filtros.psicologoId || undefined,
    paciente:    filtros.paciente    || undefined,
  })

  const { data: usuariosData } = useUsuariosQuery()
  const psicologos = usuariosData?.dados?.filter(u => u.role === 'psicologo') ?? []
  const anamneses = data?.dados ?? []

  const handleBusca = () => setFiltros(f => ({ ...f, paciente: buscaInput.trim() }))
  const handleLimpar = () => {
    setBuscaInput('')
    setFiltros(FILTROS_VAZIOS)
  }
  const temFiltro = !!(filtros.psicologoId || filtros.paciente)

  if (visualizando) {
    return (
      <AnamneseViewAdmin
        anamnese={visualizando}
        onVoltar={() => setVisualizando(null)}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Anamneses</h2>
          {!isLoading && (
            <p className="text-xs text-slate-400 mt-0.5">
              {anamneses.length} {anamneses.length === 1 ? 'registro' : 'registros'}
              {temFiltro && ' (filtrado)'}
            </p>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 space-y-1">
          <Label>Psicólogo(a)</Label>
          <Select
            value={filtros.psicologoId ?? ''}
            onValueChange={v => setFiltros(f => ({ ...f, psicologoId: v === 'todos' ? '' : v }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="Todos os psicólogos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os psicólogos</SelectItem>
              {psicologos.map(p => (
                <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1 space-y-1">
          <Label>Buscar paciente</Label>
          <div className="flex gap-2">
            <Input
              placeholder="Nome do paciente..."
              value={buscaInput}
              onChange={e => setBuscaInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleBusca()}
            />
            <Button variant="outline" size="icon" onClick={handleBusca}>
              <Search className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {temFiltro && (
          <div className="flex items-end">
            <Button variant="ghost" size="sm" onClick={handleLimpar} className="text-slate-500">
              <X className="h-3.5 w-3.5 mr-1" />
              Limpar
            </Button>
          </div>
        )}
      </div>

      {/* Conteúdo */}
      {isLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 text-slate-300 animate-spin" />
        </div>
      )}

      {!isLoading && anamneses.length === 0 && (
        <div className="flex flex-col items-center py-16 text-center">
          <FileText className="h-10 w-10 text-slate-200 mb-3" />
          <p className="text-sm font-medium text-slate-500">
            {temFiltro ? 'Nenhuma anamnese encontrada para este filtro' : 'Nenhuma anamnese registrada'}
          </p>
        </div>
      )}

      {!isLoading && anamneses.length > 0 && (
        <div className="space-y-2">
          {anamneses.map(a => {
            const nome = a.respostas.nome_paciente || '—'
            const resp = a.respostas.nome_responsaveis
            const dataEntrevista = a.respostas.data_entrevista
              ? new Date(a.respostas.data_entrevista + 'T00:00:00').toLocaleDateString('pt-BR')
              : new Date(a.createdAt).toLocaleDateString('pt-BR')

            return (
              <button
                key={a.id}
                type="button"
                className="w-full text-left"
                onClick={() => setVisualizando(a)}
              >
                <Card className={cn('transition-colors hover:border-slate-300 hover:shadow-md cursor-pointer')}>
                  <div className="flex items-center gap-3 p-4">
                    <div className="h-9 w-9 shrink-0 rounded-full bg-verde-claro flex items-center justify-center">
                      <FileText className="h-4 w-4 text-verde" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-slate-900 truncate">{nome}</p>
                        {a.atendimentoId && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 shrink-0">
                            <CalendarCheck className="h-2.5 w-2.5" />
                            Agendado
                          </span>
                        )}
                      </div>
                      {resp && (
                        <p className="text-xs text-slate-400 truncate">Resp: {resp}</p>
                      )}
                      <p className="text-xs text-slate-400 mt-0.5">
                        {dataEntrevista} · Infantojuvenil
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      {a.psicologoNome && (
                        <p className="text-xs font-medium text-slate-600 truncate max-w-[120px]">
                          {a.psicologoNome}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400 mt-0.5">Clique para ver</p>
                    </div>
                  </div>
                </Card>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
