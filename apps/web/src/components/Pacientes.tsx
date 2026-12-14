import { useState } from 'react'
import {
  ChevronLeft, ChevronDown, ChevronUp, Search, Loader2,
  Users, FileText, TrendingUp, CirclePlus, Pencil, ScrollText, Trash2,
} from 'lucide-react'
import {
  Button, Input, Textarea, Label, Card, CardHeader, CardTitle, CardContent,
  AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogAction, AlertDialogCancel,
} from '@/components/ui/index'
import { usePacientesQuery } from '@/hooks/queries/usePacientesQuery'
import { usePacienteDetalheQuery } from '@/hooks/queries/usePacienteDetalheQuery'
import { useEvolucoesQuery } from '@/hooks/queries/useEvolucoesQuery'
import { useCriarEvolucao } from '@/hooks/mutations/useCriarEvolucao'
import { useDeletarEvolucao } from '@/hooks/mutations/useDeletarEvolucao'
import { TEMPLATE_INFANTOJUVENIL } from '@/types/anamnese'
import { formatarData, formatarMoeda } from '@/lib/utils'
import type { Paciente } from '@/types/paciente'
import type { Anamnese } from '@/types/anamnese'


// ── Seção de Evoluções ────────────────────────────────────────────────────────

function EvolucoesSection({ nome }: Readonly<{ nome: string }>) {
  const { data, isLoading } = useEvolucoesQuery(nome)
  const criar = useCriarEvolucao(nome)
  const deletar = useDeletarEvolucao(nome)
  const [showForm, setShowForm] = useState(false)
  const [dataHora, setDataHora] = useState(
    () => new Date().toISOString().slice(0, 16)
  )
  const [descricao, setDescricao] = useState('')

  const evolucoes = data?.dados ?? []

  const handleSalvar = async () => {
    if (!dataHora || !descricao.trim()) return
    await criar.mutateAsync({ dataHora, descricao: descricao.trim() })
    setDescricao('')
    setDataHora(new Date().toISOString().slice(0, 16))
    setShowForm(false)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-verde" />
            Evoluções
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowForm(v => !v)}
            className="text-xs"
          >
            <CirclePlus className="h-3.5 w-3.5 mr-1" />
            Nova evolução
          </Button>
        </div>
      </CardHeader>

      {showForm && (
        <div className="px-6 pb-4 border-b border-slate-100">
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Data e hora</Label>
              <Input
                type="datetime-local"
                value={dataHora}
                onChange={e => setDataHora(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Descrição da evolução</Label>
              <Textarea
                value={descricao}
                onChange={e => setDescricao(e.target.value)}
                placeholder="Descreva a evolução do paciente..."
                className="min-h-[100px]"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setShowForm(false); setDescricao('') }}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                onClick={handleSalvar}
                disabled={criar.isPending || !dataHora || !descricao.trim()}
              >
                {criar.isPending
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : 'Salvar'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <CardContent className={showForm ? 'pt-4' : undefined}>
        {isLoading && (
          <div className="flex justify-center py-4">
            <Loader2 className="h-5 w-5 text-slate-300 animate-spin" />
          </div>
        )}

        {!isLoading && evolucoes.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-3">
            Nenhuma evolução registrada
          </p>
        )}

        {!isLoading && evolucoes.length > 0 && (
          <div className="space-y-4">
            {evolucoes.map(ev => (
              <div key={ev.id} className="relative pl-4 border-l-2 border-slate-100">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-500">
                      {new Date(ev.dataHora).toLocaleString('pt-BR', {
                        day: '2-digit', month: '2-digit', year: 'numeric',
                        hour: '2-digit', minute: '2-digit',
                      })}
                    </p>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap mt-1">
                      {ev.descricao}
                    </p>
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="shrink-0 h-7 w-7 -mt-0.5">
                        <Trash2 className="h-3.5 w-3.5 text-red-300" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Excluir evolução</AlertDialogTitle>
                        <AlertDialogDescription>
                          Deseja excluir esta evolução? Esta ação não pode ser desfeita.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel asChild>
                          <button className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors">
                            Cancelar
                          </button>
                        </AlertDialogCancel>
                        <AlertDialogAction asChild>
                          <button
                            onClick={() => deletar.mutate(ev.id)}
                            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors"
                          >
                            Excluir
                          </button>
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ── Detalhe de paciente ───────────────────────────────────────────────────────

function PacienteDetalhe({
  nome,
  onVoltar,
  onCriarAnamnese,
  onEditarAnamnese,
}: Readonly<{
  nome: string
  onVoltar: () => void
  onCriarAnamnese?: (nome: string) => void
  onEditarAnamnese?: (anamnese: Anamnese) => void
}>) {
  const { data, isLoading } = usePacienteDetalheQuery(nome)
  const [anamneseExpandida, setAnamneseExpandida] = useState(false)
  const detalhe = data?.dados

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 text-slate-300 animate-spin" />
      </div>
    )
  }

  if (!detalhe) return null

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Cabeçalho */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onVoltar}>
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div>
          <h2 className="text-base font-semibold text-slate-900">{detalhe.nome}</h2>
          <p className="text-xs text-slate-400">Paciente</p>
        </div>
      </div>

      {/* Estatísticas */}
      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-4 pb-3 text-center">
            <p className="text-2xl font-bold text-slate-900">{detalhe.totalAtendimentos}</p>
            <p className="text-xs text-slate-400 mt-0.5">Sessões</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3 text-center">
            <p className="text-lg font-bold text-emerald-600">{formatarMoeda(detalhe.totalRecebido)}</p>
            <p className="text-xs text-slate-400 mt-0.5">Recebido</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3 text-center">
            <p className="text-lg font-bold text-amber-500">{formatarMoeda(detalhe.totalPendente)}</p>
            <p className="text-xs text-slate-400 mt-0.5">Pendente</p>
          </CardContent>
        </Card>
      </div>

      {/* Anamnese */}
      {detalhe.anamnese ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-verde" />
                Anamnese Infantojuvenil
              </CardTitle>
              <div className="flex items-center gap-1">
                {onEditarAnamnese && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onEditarAnamnese(detalhe.anamnese!)}
                    className="text-xs text-slate-500"
                  >
                    <Pencil className="h-3.5 w-3.5 mr-1" />
                    Editar
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setAnamneseExpandida(v => !v)}
                  className="text-xs text-slate-500"
                >
                  {anamneseExpandida ? (
                    <><ChevronUp className="h-3.5 w-3.5 mr-1" />Recolher</>
                  ) : (
                    <><ChevronDown className="h-3.5 w-3.5 mr-1" />Ver completa</>
                  )}
                </Button>
              </div>
            </div>
            {detalhe.anamnese.respostas.data_entrevista && (
              <p className="text-xs text-slate-400 mt-0.5">
                {new Date(detalhe.anamnese.respostas.data_entrevista + 'T00:00:00').toLocaleDateString('pt-BR')}
                {detalhe.anamnese.respostas.nome_responsaveis && (
                  <> · Resp: {detalhe.anamnese.respostas.nome_responsaveis}</>
                )}
              </p>
            )}
            {detalhe.anamnese.respostas.queixa_principal && !anamneseExpandida && (
              <p className="text-sm text-slate-600 mt-2 line-clamp-2">
                {detalhe.anamnese.respostas.queixa_principal}
              </p>
            )}
          </CardHeader>

          {anamneseExpandida && (
            <CardContent>
              <div className="space-y-5 pt-1">
                {TEMPLATE_INFANTOJUVENIL.map(secao => {
                  const respondidas = secao.perguntas.filter(
                    p => detalhe.anamnese!.respostas[p.id]
                  )
                  if (respondidas.length === 0) return null
                  return (
                    <div key={secao.id}>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                        {secao.titulo}
                      </p>
                      <div className="space-y-2.5">
                        {respondidas.map(pergunta => (
                          <div key={pergunta.id}>
                            <p className="text-xs text-slate-400">{pergunta.label}</p>
                            <p className="text-sm text-slate-800 whitespace-pre-wrap">
                              {detalhe.anamnese!.respostas[pergunta.id]}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          )}
        </Card>
      ) : (
        <Card>
          <CardContent className="py-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-700">Sem anamnese registrada</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Registre as informações iniciais deste paciente
              </p>
            </div>
            {onCriarAnamnese && (
              <Button size="sm" onClick={() => onCriarAnamnese(detalhe.nome)}>
                <FileText className="h-3.5 w-3.5 mr-1.5" />
                Cadastrar Anamnese
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Evoluções — apenas disponível após anamnese cadastrada */}
      {detalhe.anamnese && <EvolucoesSection nome={detalhe.nome} />}

      {/* Atendimentos */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-verde" />
            Histórico de Atendimentos
          </CardTitle>
        </CardHeader>
        <CardContent>
          {detalhe.atendimentos.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-2">Nenhum atendimento registrado</p>
          ) : (
            <div className="space-y-2">
              {detalhe.atendimentos.map(a => (
                <div
                  key={a.id}
                  className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-slate-700 truncate">{a.tipoRegistro}</p>
                    <p className="text-xs text-slate-400">{formatarData(a.data)}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-medium text-slate-700">{formatarMoeda(a.valor)}</span>
                    <span className={`badge-${a.statusPagamento}`}>
                      {a.statusPagamento}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ── Card de paciente na lista ─────────────────────────────────────────────────

function PacienteCard({
  paciente,
  onClick,
}: Readonly<{ paciente: Paciente; onClick: () => void }>) {
  const inicial = paciente.nome.charAt(0).toUpperCase()
  const ultimaData = paciente.ultimoAtendimento
    ? formatarData(paciente.ultimoAtendimento)
    : '—'

  return (
    <button type="button" className="w-full text-left" onClick={onClick}>
      <Card className="transition-colors hover:border-slate-300 hover:shadow-md cursor-pointer">
        <div className="flex items-center gap-3 p-4">
          <div className="h-10 w-10 shrink-0 rounded-full bg-verde-claro flex items-center justify-center">
            <span className="text-sm font-bold text-verde">{inicial}</span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-medium text-slate-900 truncate">{paciente.nome}</p>
              {paciente.anamneseId && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 shrink-0">
                  <FileText className="h-2.5 w-2.5" />
                  Anamnese
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Última sessão: {ultimaData}
            </p>
          </div>

          <div className="shrink-0 text-right space-y-0.5">
            <p className="text-sm font-semibold text-slate-700">
              {paciente.totalAtendimentos}
              <span className="text-xs font-normal text-slate-400 ml-1">
                {paciente.totalAtendimentos === 1 ? 'sessão' : 'sessões'}
              </span>
            </p>
            <p className="text-xs text-emerald-600 font-medium">{formatarMoeda(paciente.totalRecebido)}</p>
          </div>
        </div>
      </Card>
    </button>
  )
}

// ── Lista de pacientes ────────────────────────────────────────────────────────

function PacientesList({
  onSelecionar,
}: Readonly<{ onSelecionar: (nome: string) => void }>) {
  const { data, isLoading } = usePacientesQuery()
  const [busca, setBusca] = useState('')

  const pacientes = (data?.dados ?? []).filter(p =>
    !busca || p.nome.toLowerCase().includes(busca.toLowerCase())
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Pacientes</h2>
          {!isLoading && (
            <p className="text-xs text-slate-400 mt-0.5">
              {data?.total ?? 0} {(data?.total ?? 0) === 1 ? 'paciente' : 'pacientes'}
            </p>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input
          placeholder="Buscar paciente..."
          value={busca}
          onChange={e => setBusca(e.target.value)}
          className="pl-9"
        />
      </div>

      {isLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 text-slate-300 animate-spin" />
        </div>
      )}

      {!isLoading && pacientes.length === 0 && (
        <div className="flex flex-col items-center py-16 text-center">
          <Users className="h-10 w-10 text-slate-200 mb-3" />
          <p className="text-sm font-medium text-slate-500">
            {busca ? 'Nenhum paciente encontrado' : 'Nenhum paciente registrado'}
          </p>
          {!busca && (
            <p className="text-xs text-slate-400 mt-1">
              Os pacientes aparecem automaticamente ao registrar atendimentos ou anamneses
            </p>
          )}
        </div>
      )}

      {!isLoading && pacientes.length > 0 && (
        <div className="space-y-2">
          {pacientes.map(p => (
            <PacienteCard
              key={p.nome}
              paciente={p}
              onClick={() => onSelecionar(p.nome)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

interface PacientesProps {
  onCriarAnamnese?: (paciente: string) => void
  onEditarAnamnese?: (anamnese: Anamnese) => void
}

export function Pacientes({ onCriarAnamnese, onEditarAnamnese }: Readonly<PacientesProps> = {}) {
  const [pacienteSelecionado, setPacienteSelecionado] = useState<string | null>(null)

  if (pacienteSelecionado) {
    return (
      <PacienteDetalhe
        nome={pacienteSelecionado}
        onVoltar={() => setPacienteSelecionado(null)}
        onCriarAnamnese={onCriarAnamnese}
        onEditarAnamnese={onEditarAnamnese}
      />
    )
  }

  return <PacientesList onSelecionar={setPacienteSelecionado} />
}
