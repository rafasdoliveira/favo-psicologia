import { useState } from 'react'
import {
  ChevronLeft, ChevronDown, ChevronUp, Search, X,
  Loader2, Users, FileText, TrendingUp,
} from 'lucide-react'
import {
  Button, Input, Label, Card, CardHeader, CardTitle, CardContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/index'
import { useAdminPacientesQuery } from '@/hooks/queries/useAdminPacientesQuery'
import { useAdminPacienteDetalheQuery } from '@/hooks/queries/usePacienteDetalheQuery'
import { useUsuariosQuery } from '@/hooks/queries/useUsuariosQuery'
import { TEMPLATE_INFANTOJUVENIL } from '@/types/anamnese'
import { formatarData, formatarMoeda } from '@/lib/utils'
import type { Paciente } from '@/types/paciente'
import type { StatusPagamento } from '@/types/atendimento'
import type { FiltrosAdminPaciente } from '@/hooks/queries/useAdminPacientesQuery'

// ── Detalhe (admin) ───────────────────────────────────────────────────────────

function AdminPacienteDetalhe({
  nome,
  psicologoId,
  psicologoNome,
  onVoltar,
}: Readonly<{
  nome: string
  psicologoId: string
  psicologoNome?: string
  onVoltar: () => void
}>) {
  const { data, isLoading } = useAdminPacienteDetalheQuery(nome, psicologoId)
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
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onVoltar}>
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div>
          <h2 className="text-base font-semibold text-slate-900">{detalhe.nome}</h2>
          {psicologoNome && (
            <p className="text-xs text-slate-500">
              Psicólogo(a): <span className="font-medium">{psicologoNome}</span>
            </p>
          )}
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
          <CardContent className="py-4">
            <p className="text-sm text-slate-400 text-center">Sem anamnese registrada</p>
          </CardContent>
        </Card>
      )}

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
                    <span className={`badge-${a.statusPagamento as StatusPagamento}`}>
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

// ── Lista admin ───────────────────────────────────────────────────────────────

type Selecionado = { nome: string; psicologoId: string; psicologoNome?: string } | null

const FILTROS_VAZIOS: FiltrosAdminPaciente = { psicologoId: '', paciente: '' }

export function AdminPacientes() {
  const [filtros, setFiltros] = useState<FiltrosAdminPaciente>(FILTROS_VAZIOS)
  const [buscaInput, setBuscaInput] = useState('')
  const [selecionado, setSelecionado] = useState<Selecionado>(null)

  const { data, isLoading } = useAdminPacientesQuery({
    psicologoId: filtros.psicologoId || undefined,
    paciente:    filtros.paciente    || undefined,
  })
  const { data: usuariosData } = useUsuariosQuery()
  const psicologos = usuariosData?.dados?.filter(u => u.role === 'psicologo') ?? []
  const pacientes = data?.dados ?? []
  const temFiltro = !!(filtros.psicologoId || filtros.paciente)

  const handleBusca = () => setFiltros(f => ({ ...f, paciente: buscaInput.trim() }))
  const handleLimpar = () => { setBuscaInput(''); setFiltros(FILTROS_VAZIOS) }

  const handleSelecionar = (p: Paciente) => {
    if (!p.psicologoId) return
    setSelecionado({ nome: p.nome, psicologoId: p.psicologoId, psicologoNome: p.psicologoNome })
  }

  if (selecionado) {
    return (
      <AdminPacienteDetalhe
        nome={selecionado.nome}
        psicologoId={selecionado.psicologoId}
        psicologoNome={selecionado.psicologoNome}
        onVoltar={() => setSelecionado(null)}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Pacientes</h2>
          {!isLoading && (
            <p className="text-xs text-slate-400 mt-0.5">
              {pacientes.length} {pacientes.length === 1 ? 'paciente' : 'pacientes'}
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

      {/* Lista */}
      {isLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 text-slate-300 animate-spin" />
        </div>
      )}

      {!isLoading && pacientes.length === 0 && (
        <div className="flex flex-col items-center py-16 text-center">
          <Users className="h-10 w-10 text-slate-200 mb-3" />
          <p className="text-sm font-medium text-slate-500">
            {temFiltro ? 'Nenhum paciente encontrado' : 'Nenhum paciente registrado'}
          </p>
        </div>
      )}

      {!isLoading && pacientes.length > 0 && (
        <div className="space-y-2">
          {pacientes.map(p => {
            const key = `${p.psicologoId}-${p.nome}`
            const inicial = p.nome.charAt(0).toUpperCase()
            const ultimaData = p.ultimoAtendimento ? formatarData(p.ultimoAtendimento) : '—'

            return (
              <button
                key={key}
                type="button"
                className="w-full text-left"
                onClick={() => handleSelecionar(p)}
              >
                <Card className="transition-colors hover:border-slate-300 hover:shadow-md cursor-pointer">
                  <div className="flex items-center gap-3 p-4">
                    <div className="h-10 w-10 shrink-0 rounded-full bg-verde-claro flex items-center justify-center">
                      <span className="text-sm font-bold text-verde">{inicial}</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-slate-900 truncate">{p.nome}</p>
                        {p.anamneseId && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 shrink-0">
                            <FileText className="h-2.5 w-2.5" />
                            Anamnese
                          </span>
                        )}
                      </div>
                      {p.psicologoNome && (
                        <p className="text-xs text-slate-500 truncate">{p.psicologoNome}</p>
                      )}
                      <p className="text-xs text-slate-400">Última sessão: {ultimaData}</p>
                    </div>

                    <div className="shrink-0 text-right space-y-0.5">
                      <p className="text-sm font-semibold text-slate-700">
                        {p.totalAtendimentos}
                        <span className="text-xs font-normal text-slate-400 ml-1">
                          {p.totalAtendimentos === 1 ? 'sessão' : 'sessões'}
                        </span>
                      </p>
                      <p className="text-xs text-emerald-600 font-medium">{formatarMoeda(p.totalRecebido)}</p>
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
