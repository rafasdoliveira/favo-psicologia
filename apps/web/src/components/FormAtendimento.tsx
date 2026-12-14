import { useState } from 'react'
import { CalendarPlus, RefreshCw } from 'lucide-react'
import {
  Button, Input, Label, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem, Card, CardHeader, CardTitle, CardContent, Checkbox,
} from '@/components/ui/index'
import {
  TIPOS_REGISTRO, LABELS_PACIENTE, INTERVALOS,
  calcularDatasRepeticao, formatarData, formatarMoeda, toDatetimeLocal,
} from '@/lib/utils'
import type { CriarAtendimentoInput, TipoRegistro, StatusPagamento } from '@/types/atendimento'

const DURAÇÕES = [
  { value: '50', label: '50 minutos' },
  { value: '60', label: '60 minutos' },
  { value: '90', label: '90 minutos' },
  { value: '120', label: '120 minutos' },
]

const MODO_LABELS: Record<'sessao' | 'total', string> = {
  sessao: 'Por sessão',
  total: 'Total',
}

// ── Module-level helper components ────────────────────────────────────────────

interface ValorHintProps {
  valor: number
  numSessoes: number
  modo: 'sessao' | 'total'
}

function ValorHint({ valor, numSessoes, modo }: Readonly<ValorHintProps>) {
  if (modo === 'sessao') {
    return (
      <p className="text-xs text-slate-500 mt-1.5">
        {numSessoes} sessões × {formatarMoeda(valor)} ={' '}
        <strong className="text-slate-700">{formatarMoeda(numSessoes * valor)}</strong> total
      </p>
    )
  }
  return (
    <p className="text-xs text-slate-500 mt-1.5">
      {formatarMoeda(valor)} ÷ {numSessoes} sessões ≈{' '}
      <strong className="text-slate-700">{formatarMoeda(valor / numSessoes)}</strong> por sessão
    </p>
  )
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface FormState {
  tipoRegistro: TipoRegistro
  paciente: string
  data: string
  duracao: string
  statusPagamento: StatusPagamento
  valor: string
  observacoes: string
}

const defaultForm: FormState = {
  tipoRegistro: 'Atendimento',
  paciente: '',
  data: toDatetimeLocal(new Date().toISOString()),
  duracao: '50',
  statusPagamento: 'Pendente',
  valor: '',
  observacoes: '',
}

interface FormAtendimentoProps {
  onSalvar: (dados: CriarAtendimentoInput) => Promise<void>
  loading: boolean
}

// ── Component ─────────────────────────────────────────────────────────────────

export function FormAtendimento({ onSalvar, loading }: Readonly<FormAtendimentoProps>) {
  const [form, setForm] = useState<FormState>(defaultForm)
  const [repetir, setRepetir] = useState(false)
  const [frequencia, setFrequencia] = useState('semanal')
  const [modoEnc, setModoEnc] = useState<'qtd' | 'data'>('qtd')
  const [qtdRep, setQtdRep] = useState(4)
  const [dataLimite, setDataLimite] = useState(() => {
    const d = new Date()
    d.setMonth(d.getMonth() + 3)
    return d.toISOString().slice(0, 10)
  })
  const [valorModo, setValorModo] = useState<'sessao' | 'total'>('sessao')

  const set  = (k: keyof FormState) => (v: string) => setForm(f => ({ ...f, [k]: v }))
  const setE = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  const datas = repetir
    ? calcularDatasRepeticao({ data: form.data, frequencia, modoEncerramento: modoEnc, qtdRepeticoes: qtdRep, dataLimite })
    : []

  const numSessoes   = datas.length
  const valorNum     = Number.parseFloat(form.valor)
  const mostrarHint  = repetir && numSessoes > 1 && valorNum > 0

  const valorDisplay = form.valor
    ? Number(form.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : ''

  const handleValorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '')
    if (!digits) { setForm(f => ({ ...f, valor: '' })); return }
    setForm(f => ({ ...f, valor: (Number(digits) / 100).toFixed(2) }))
  }

  const handleValorModoChange = (newModo: 'sessao' | 'total') => {
    if (newModo === valorModo) return
    if (!Number.isNaN(valorNum) && valorNum > 0 && numSessoes > 1) {
      const convertido = newModo === 'total'
        ? (valorNum * numSessoes).toFixed(2)
        : (valorNum / numSessoes).toFixed(2)
      setForm(f => ({ ...f, valor: convertido }))
    }
    setValorModo(newModo)
  }

  const handleRepetirToggle = (checked: boolean) => {
    if (!checked && valorModo === 'total') {
      if (!Number.isNaN(valorNum) && valorNum > 0 && numSessoes > 1) {
        setForm(f => ({ ...f, valor: (valorNum / numSessoes).toFixed(2) }))
      }
      setValorModo('sessao')
    }
    setRepetir(checked)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.paciente.trim()) return

    const valorFinal = valorModo === 'total' && repetir && numSessoes > 1
      ? String((valorNum / numSessoes).toFixed(2))
      : form.valor

    await onSalvar({
      ...form,
      valor: valorFinal,
      repetir,
      frequencia,
      datasRepeticao: datas.map(d => d.toISOString()),
    })
    setForm(defaultForm)
    setRepetir(false)
    setValorModo('sessao')
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Novo registro</CardTitle>
      </CardHeader>
      <CardContent className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <Label>Tipo de registro *</Label>
              <Select value={form.tipoRegistro} onValueChange={set('tipoRegistro')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIPOS_REGISTRO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label>{LABELS_PACIENTE[form.tipoRegistro] ?? 'Identificação'} *</Label>
              <Input
                value={form.paciente}
                onChange={setE('paciente')}
                placeholder="Nome..."
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Data e horário *</Label>
              <Input type="datetime-local" value={form.data} onChange={setE('data')} required />
            </div>

            <div className="space-y-1.5">
              <Label>Duração</Label>
              <Select value={form.duracao} onValueChange={set('duracao')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DURAÇÕES.map(d => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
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

            {/* Valor — com toggle por sessão / total quando repetir está ativo */}
            <div className="space-y-1.5">
              {repetir && numSessoes > 1 ? (
                <div className="flex items-center justify-between gap-2">
                  <Label>Valor (R$)</Label>
                  <div className="flex rounded-md border border-slate-200 overflow-hidden text-[11px] shrink-0">
                    {(['sessao', 'total'] as const).map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleValorModoChange(m)}
                        className={`px-2 py-0.5 transition-colors ${
                          valorModo === m
                            ? 'bg-verde text-white font-medium'
                            : 'bg-white text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {MODO_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <Label>Valor (R$)</Label>
              )}
              <Input
                type="text"
                inputMode="numeric"
                placeholder="0,00"
                value={valorDisplay}
                onChange={handleValorChange}
              />
              {mostrarHint && (
                <ValorHint valor={valorNum} numSessoes={numSessoes} modo={valorModo} />
              )}
            </div>

            <div className="sm:col-span-2 lg:col-span-4 space-y-1.5">
              <Label>Observações</Label>
              <Input
                placeholder="Anotações opcionais..."
                value={form.observacoes}
                onChange={setE('observacoes')}
              />
            </div>
          </div>

          {/* Toggle repetição */}
          <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-lg border border-slate-200 px-4 py-3 hover:bg-slate-50 transition-colors">
            <Checkbox checked={repetir} onCheckedChange={(v) => handleRepetirToggle(v === true)} />
            <RefreshCw className="h-4 w-4 text-slate-400" />
            <span className="text-sm text-slate-700">Repetir atendimento</span>
          </label>

          {repetir && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label>Frequência</Label>
                  <Select value={frequencia} onValueChange={setFrequencia}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(INTERVALOS).map(([k]) => (
                        <SelectItem key={k} value={k}>{k.charAt(0).toUpperCase() + k.slice(1)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Encerrar após</Label>
                  <div className="flex rounded-lg border border-slate-200 overflow-hidden">
                    {(['qtd', 'data'] as const).map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModoEnc(m)}
                        className={`flex-1 text-xs py-2 px-2 transition-colors ${
                          modoEnc === m ? 'bg-verde text-white font-medium' : 'bg-white text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {m === 'qtd' ? 'Nº repetições' : 'Data limite'}
                      </button>
                    ))}
                  </div>
                </div>

                {modoEnc === 'qtd' ? (
                  <div className="space-y-1.5">
                    <Label>Repetições</Label>
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      value={qtdRep}
                      onChange={e => setQtdRep(Number(e.target.value))}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label>Data limite</Label>
                    <Input type="date" value={dataLimite} onChange={e => setDataLimite(e.target.value)} />
                  </div>
                )}
              </div>

              {datas.length > 0 && (
                <div className="rounded-md bg-verde-claro border border-verde/20 px-3 py-2">
                  <p className="text-xs text-verde-texto leading-relaxed">
                    📅 <strong>{datas.length}</strong> eventos a cada {INTERVALOS[frequencia]?.label}:{' '}
                    {datas.slice(0, 6).map(d => formatarData(d.toISOString())).join(' · ')}
                    {datas.length > 6 && ` e mais ${datas.length - 6}...`}
                  </p>
                </div>
              )}
            </div>
          )}

          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            <CalendarPlus className="h-4 w-4" />
            {loading ? 'Salvando...' : 'Salvar e adicionar ao calendário'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
