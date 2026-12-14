export type StatusSuporte = 'aberto' | 'respondido' | 'fechado'

export interface Suporte {
  id: string
  userId: string
  psicologoNome?: string | null
  assunto: string
  mensagem: string
  status: StatusSuporte
  resposta?: string | null
  createdAt: string
  updatedAt: string
}

export interface CriarSuporteInput {
  assunto: string
  mensagem: string
}
