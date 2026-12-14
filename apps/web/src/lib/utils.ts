import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { TipoRegistro } from '@/types/atendimento'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const TIPOS_REGISTRO: TipoRegistro[] = [
  'Assessoria',
  'Atendimento',
  'Avaliação Neuropsicológica',
  'Cursos',
  'Orientação Parental',
  'Palestras',
  'Visita Escolar',
]

export const LABELS_PACIENTE: Partial<Record<TipoRegistro, string>> = {
  Atendimento: 'Nome do paciente',
  'Avaliação Neuropsicológica': 'Nome do paciente',
  'Orientação Parental': 'Nome do responsável',
  'Visita Escolar': 'Nome da escola',
  Palestras: 'Local / Instituição',
  Cursos: 'Nome do curso / Local',
  Assessoria: 'Nome do cliente / Instituição',
}

export const INTERVALOS: Record<string, { dias: number; label: string }> = {
  diario:     { dias: 1,   label: 'dia' },
  semanal:    { dias: 7,   label: 'semana' },
  quinzenal:  { dias: 15,  label: '15 dias' },
  mensal:     { dias: 30,  label: 'mês' },
  bimestral:  { dias: 60,  label: '2 meses' },
  trimestral: { dias: 90,  label: '3 meses' },
  semestral:  { dias: 180, label: '6 meses' },
}

export function formatarData(iso: string | undefined | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return (
    d.toLocaleDateString('pt-BR') +
    ' ' +
    d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  )
}

export function formatarMoeda(valor: number | string | undefined | null): string {
  return Number(valor ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function calcularDatasRepeticao(params: {
  data: string
  frequencia: string
  modoEncerramento: 'qtd' | 'data'
  qtdRepeticoes: number | string
  dataLimite: string
}): Date[] {
  const { data, frequencia, modoEncerramento, qtdRepeticoes, dataLimite } = params
  if (!data || !INTERVALOS[frequencia]) return []
  const base = new Date(data)
  const intervalo = INTERVALOS[frequencia]
  const datas: Date[] = []

  if (modoEncerramento === 'qtd') {
    const qtd = Math.min(parseInt(String(qtdRepeticoes)) || 1, 365)
    for (let i = 0; i < qtd; i++) {
      datas.push(new Date(base.getTime() + i * intervalo.dias * 86400000))
    }
  } else {
    if (!dataLimite) return []
    const limite = new Date(dataLimite + 'T23:59:59')
    let atual = new Date(base)
    while (atual <= limite && datas.length < 365) {
      datas.push(new Date(atual))
      atual = new Date(atual.getTime() + intervalo.dias * 86400000)
    }
  }
  return datas
}

export function toDatetimeLocal(iso: string | undefined | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}
