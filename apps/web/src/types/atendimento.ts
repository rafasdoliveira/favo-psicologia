export type StatusPagamento = 'Pago' | 'Pendente' | 'Cancelado'

export type TipoRegistro =
  | 'Assessoria'
  | 'Atendimento'
  | 'Avaliação Neuropsicológica'
  | 'Cursos'
  | 'Orientação Parental'
  | 'Palestras'
  | 'Visita Escolar'

export interface Atendimento {
  id: string
  tipoRegistro: TipoRegistro
  paciente: string
  data: string
  duracao: number
  valor: number
  statusPagamento: StatusPagamento
  observacoes: string
  eventoId: string
  userId?: string | null
  psicologoNome?: string | null
  createdAt: string
  updatedAt: string
}

export interface ResumoMes {
  total: number
  recebido: number
  pendente: number
}

export interface FiltrosAtendimento {
  paciente?: string
  status?: StatusPagamento | 'Todos'
  tipo?: TipoRegistro | 'Todos'
}

export interface CriarAtendimentoInput {
  tipoRegistro: TipoRegistro
  paciente: string
  data: string
  duracao: string
  statusPagamento: StatusPagamento
  valor: string
  observacoes: string
  repetir: boolean
  frequencia: string
  datasRepeticao: string[]
}

export interface EditarAtendimentoInput {
  tipoRegistro?: TipoRegistro
  paciente?: string
  data?: string
  duracao?: string
  statusPagamento?: StatusPagamento
  valor?: string
  observacoes?: string
}
