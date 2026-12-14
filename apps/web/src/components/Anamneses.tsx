import { useState, useEffect } from 'react'
import {
  PlusCircle, ChevronLeft, ChevronRight, Eye, Pencil, Trash2,
  FileText, Loader2, CalendarCheck,
} from 'lucide-react'
import {
  Button, Input, Textarea, Label, Card, CardHeader, CardTitle, CardContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogAction, AlertDialogCancel,
} from '@/components/ui/index'
import { useAnamnesesQuery } from '@/hooks/queries/useAnamnesesQuery'
import { useCriarAnamnese } from '@/hooks/mutations/useCriarAnamnese'
import { useEditarAnamnese } from '@/hooks/mutations/useEditarAnamnese'
import { useDeletarAnamnese } from '@/hooks/mutations/useDeletarAnamnese'
import { TEMPLATE_INFANTOJUVENIL } from '@/types/anamnese'
import type { Anamnese, Pergunta, Respostas, AgendamentoDados } from '@/types/anamnese'
import { cn } from '@/lib/utils'

const TIPOS_REGISTRO = [
  'Assessoria',
  'Atendimento',
  'Avaliação Neuropsicológica',
  'Cursos',
  'Orientação Parental',
  'Palestras',
  'Visita Escolar',
]

const AGENDAMENTO_VAZIO: AgendamentoDados = {
  data: '', tipoRegistro: '', duracao: '50',
  valor: '', statusPagamento: 'Pendente', observacoes: '',
}

// ── Campo individual ──────────────────────────────────────────────────────────

function CampoAnamnese({
  pergunta,
  value,
  onChange,
}: Readonly<{
  pergunta: Pergunta
  value: string | undefined
  onChange: (v: string) => void
}>) {
  if (pergunta.tipo === 'sim-nao') {
    return (
      <div className="flex gap-2">
        {(['Sim', 'Não'] as const).map(opt => (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt)}
            className={cn(
              'px-5 py-1.5 rounded-full text-sm font-medium border transition-colors',
              value === opt
                ? 'bg-verde text-white border-verde'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            )}
          >
            {opt}
          </button>
        ))}
      </div>
    )
  }

  if (pergunta.tipo === 'textarea') {
    return (
      <Textarea
        value={value ?? ''}
        onChange={e => onChange(e.target.value)}
        placeholder="Descreva aqui..."
        className="min-h-[88px]"
      />
    )
  }

  let inputType = 'text'
  if (pergunta.tipo === 'date') inputType = 'date'
  else if (pergunta.tipo === 'tel') inputType = 'tel'

  return (
    <Input
      type={inputType}
      value={value ?? ''}
      onChange={e => onChange(e.target.value)}
    />
  )
}

// ── Step de agendamento (passo extra após as seções) ──────────────────────────

function AgendamentoStep({
  dados,
  onChange,
}: Readonly<{
  dados: AgendamentoDados
  onChange: (d: AgendamentoDados) => void
}>) {
  const set = (field: keyof AgendamentoDados) => (v: string) =>
    onChange({ ...dados, [field]: v })

  return (
    <div className="space-y-5">
      <div className="rounded-lg bg-slate-50 border border-slate-100 px-4 py-3">
        <p className="text-xs text-slate-500">
          Preencha os dados do primeiro atendimento para criar o registro de agenda vinculado.
          Todos os campos são opcionais — você pode salvar a anamnese sem agendamento.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Data e hora</Label>
          <Input
            type="datetime-local"
            value={dados.data}
            onChange={e => set('data')(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Tipo de registro</Label>
          <Select value={dados.tipoRegistro} onValueChange={set('tipoRegistro')}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              {TIPOS_REGISTRO.map(t => (
                <SelectItem key={t} value={t}>{t}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Duração (min)</Label>
          <Input
            type="number"
            min="10"
            step="5"
            value={dados.duracao}
            onChange={e => set('duracao')(e.target.value)}
            placeholder="50"
          />
        </div>

        <div className="space-y-1.5">
          <Label>Valor da sessão (R$)</Label>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={dados.valor}
            onChange={e => set('valor')(e.target.value)}
            placeholder="0,00"
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label>Status de pagamento</Label>
          <Select value={dados.statusPagamento} onValueChange={set('statusPagamento')}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Pendente">Pendente</SelectItem>
              <SelectItem value="Pago">Pago</SelectItem>
              <SelectItem value="Cancelado">Cancelado</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label>Observações</Label>
          <Textarea
            value={dados.observacoes}
            onChange={e => set('observacoes')(e.target.value)}
            placeholder="Observações sobre o atendimento..."
            className="min-h-[72px]"
          />
        </div>
      </div>
    </div>
  )
}

// ── Wizard de formulário ──────────────────────────────────────────────────────

const TOTAL_STEPS = TEMPLATE_INFANTOJUVENIL.length + 1 // +1 agendamento
const AGENDAMENTO_STEP = TEMPLATE_INFANTOJUVENIL.length

function AnamneseFormWizard({
  initial,
  initialAgendamento,
  onSave,
  onCancel,
  isSaving,
  temAtendimento,
}: Readonly<{
  initial?: Respostas
  initialAgendamento?: AgendamentoDados
  onSave: (respostas: Respostas, agendamento?: AgendamentoDados) => Promise<void>
  onCancel: () => void
  isSaving: boolean
  temAtendimento?: boolean
}>) {
  const [step, setStep] = useState(0)
  const [respostas, setRespostas] = useState<Respostas>(initial ?? {})
  const [agendamento, setAgendamento] = useState<AgendamentoDados>(
    initialAgendamento ?? AGENDAMENTO_VAZIO
  )

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [step])

  const isAgendamentoStep = step === AGENDAMENTO_STEP
  const isFirst = step === 0
  const isLast = step === TOTAL_STEPS - 1
  const progress = ((step + 1) / TOTAL_STEPS) * 100

  const secaoTitulo = isAgendamentoStep
    ? 'Agendamento Inicial'
    : TEMPLATE_INFANTOJUVENIL[step].titulo

  const handleChange = (id: string, valor: string) =>
    setRespostas(prev => ({ ...prev, [id]: valor }))

  const handleSave = async () => {
    const agendamentoValido = agendamento.data && agendamento.tipoRegistro
    await onSave(respostas, agendamentoValido ? agendamento : undefined)
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Anamnese Infantojuvenil</h2>
          <p className="text-xs text-slate-400 mt-0.5">Preencha todas as seções</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancelar</Button>
      </div>

      {/* Progresso */}
      <div className="mb-6 space-y-1.5">
        <div className="flex justify-between text-xs text-slate-500">
          <span className="font-medium">{secaoTitulo}</span>
          <span className="text-slate-400">{step + 1} / {TOTAL_STEPS}</span>
        </div>
        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-verde rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Conteúdo do passo */}
      {isAgendamentoStep ? (
        <>
          {temAtendimento && (
            <div className="mb-5 flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-100 px-4 py-3">
              <CalendarCheck className="h-4 w-4 text-emerald-500 shrink-0" />
              <p className="text-xs text-emerald-700">
                Esta anamnese já tem um atendimento vinculado. Editar estes campos não criará um novo.
              </p>
            </div>
          )}
          <AgendamentoStep dados={agendamento} onChange={setAgendamento} />
        </>
      ) : (
        <>
          {TEMPLATE_INFANTOJUVENIL[step].descricao && (
            <p className="mb-5 text-sm text-slate-500 bg-slate-50 rounded-lg px-4 py-3 border border-slate-100">
              {TEMPLATE_INFANTOJUVENIL[step].descricao}
            </p>
          )}
          <div className="space-y-5">
            {TEMPLATE_INFANTOJUVENIL[step].perguntas.map(pergunta => (
              <div key={pergunta.id} className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600">
                  {pergunta.label}
                  {pergunta.obrigatorio && <span className="text-red-400 ml-0.5">*</span>}
                </Label>
                {pergunta.descricao && (
                  <p className="text-xs text-slate-400 leading-relaxed">{pergunta.descricao}</p>
                )}
                <CampoAnamnese
                  pergunta={pergunta}
                  value={respostas[pergunta.id]}
                  onChange={v => handleChange(pergunta.id, v)}
                />
              </div>
            ))}
          </div>
        </>
      )}

      {/* Navegação */}
      <div className="flex justify-between mt-8 pt-5 border-t border-slate-100">
        <Button
          variant="outline"
          onClick={() => setStep(s => s - 1)}
          disabled={isFirst}
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Anterior
        </Button>

        {isLast ? (
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Salvando...</>
            ) : 'Salvar anamnese'}
          </Button>
        ) : (
          <Button onClick={() => setStep(s => s + 1)}>
            Próximo
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        )}
      </div>
    </div>
  )
}

// ── Visualização de anamnese preenchida ───────────────────────────────────────

function AnamneseView({
  anamnese,
  onEditar,
  onVoltar,
}: Readonly<{
  anamnese: Anamnese
  onEditar: () => void
  onVoltar: () => void
}>) {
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
          {anamnese.atendimentoId && (
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              <CalendarCheck className="h-3 w-3" />
              Atendimento vinculado
            </span>
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={onVoltar}>Voltar</Button>
          <Button size="sm" onClick={onEditar}>Editar</Button>
        </div>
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

// ── Lista de anamneses ────────────────────────────────────────────────────────

function AnamnesesList({
  onNova,
  onEditar,
  onVisualizar,
}: Readonly<{
  onNova: () => void
  onEditar: (a: Anamnese) => void
  onVisualizar: (a: Anamnese) => void
}>) {
  const { data, isLoading } = useAnamnesesQuery()
  const deletar = useDeletarAnamnese()
  const anamneses = data?.dados ?? []

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Anamneses</h2>
          {!isLoading && (
            <p className="text-xs text-slate-400 mt-0.5">
              {anamneses.length} {anamneses.length === 1 ? 'registro' : 'registros'}
            </p>
          )}
        </div>
        <Button size="sm" onClick={onNova}>
          <PlusCircle className="h-4 w-4 mr-1.5" />
          Nova anamnese
        </Button>
      </div>

      {isLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 text-slate-300 animate-spin" />
        </div>
      )}

      {!isLoading && anamneses.length === 0 && (
        <div className="flex flex-col items-center py-16 text-center">
          <FileText className="h-10 w-10 text-slate-200 mb-3" />
          <p className="text-sm font-medium text-slate-500">Nenhuma anamnese registrada</p>
          <p className="text-xs text-slate-400 mt-1">Clique em "Nova anamnese" para começar</p>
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
              <Card key={a.id}>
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
                    <p className="text-xs text-slate-400 mt-0.5">{dataEntrevista} · Infantojuvenil</p>
                  </div>
                  <div className="flex gap-0.5 shrink-0">
                    <Button variant="ghost" size="icon" onClick={() => onVisualizar(a)} title="Visualizar">
                      <Eye className="h-4 w-4 text-slate-400" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => onEditar(a)} title="Editar">
                      <Pencil className="h-4 w-4 text-slate-400" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" title="Excluir">
                          <Trash2 className="h-4 w-4 text-red-400" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir anamnese</AlertDialogTitle>
                          <AlertDialogDescription>
                            Deseja excluir a anamnese de <strong>{nome}</strong>? Esta ação não pode ser desfeita.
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
                              onClick={() => deletar.mutate(a.id)}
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
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

type View = 'list' | 'form' | 'view'

interface AnamnesProps {
  pacienteInicial?: string
  anamneseParaEditar?: Anamnese
  onConcluir?: () => void
}

export function Anamneses(props: AnamnesProps = {}) {
  const { pacienteInicial, anamneseParaEditar, onConcluir } = props
  const viaExterna = !!(pacienteInicial || anamneseParaEditar)

  const [view, setView] = useState<View>(viaExterna ? 'form' : 'list')
  const [editando, setEditando] = useState<Anamnese | null>(anamneseParaEditar ?? null)
  const [visualizando, setVisualizando] = useState<Anamnese | null>(null)

  const criar = useCriarAnamnese()
  const editar = useEditarAnamnese()

  const handleNova = () => {
    setEditando(null)
    setView('form')
  }

  const handleEditar = (a: Anamnese) => {
    setEditando(a)
    setView('form')
  }

  const handleVisualizar = (a: Anamnese) => {
    setVisualizando(a)
    setView('view')
  }

  const handleSave = async (respostas: Respostas, agendamento?: AgendamentoDados) => {
    if (editando) {
      await editar.mutateAsync({ id: editando.id, respostas, agendamento })
    } else {
      await criar.mutateAsync({ respostas, agendamento })
    }
    if (onConcluir) {
      onConcluir()
    } else {
      setView('list')
      setEditando(null)
    }
  }

  const handleCancel = () => {
    if (onConcluir) {
      onConcluir()
    } else {
      setView('list')
      setEditando(null)
      setVisualizando(null)
    }
  }

  const initialRespostas = editando?.respostas
    ?? (pacienteInicial ? { nome_paciente: pacienteInicial } : undefined)

  if (view === 'form') {
    return (
      <AnamneseFormWizard
        initial={initialRespostas}
        onSave={handleSave}
        onCancel={handleCancel}
        isSaving={criar.isPending || editar.isPending}
        temAtendimento={!!editando?.atendimentoId}
      />
    )
  }

  if (view === 'view' && visualizando) {
    return (
      <AnamneseView
        anamnese={visualizando}
        onEditar={() => handleEditar(visualizando)}
        onVoltar={handleCancel}
      />
    )
  }

  return (
    <AnamnesesList
      onNova={handleNova}
      onEditar={handleEditar}
      onVisualizar={handleVisualizar}
    />
  )
}
