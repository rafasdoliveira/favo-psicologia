import type { Atendimento } from '@/types/atendimento'
import type { Anamnese } from '@/types/anamnese'

export interface Paciente {
  nome: string
  totalAtendimentos: number
  ultimoAtendimento: string | null
  totalRecebido: number
  totalPendente: number
  anamneseId: string | null
  psicologoId?: string
  psicologoNome?: string
}

export interface PacienteDetalhe {
  nome: string
  psicologoId?: string
  totalAtendimentos: number
  ultimoAtendimento: string | null
  totalRecebido: number
  totalPendente: number
  atendimentos: Atendimento[]
  anamnese: Anamnese | null
}
