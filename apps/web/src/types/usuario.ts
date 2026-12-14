export type RolePerfil = 'admin' | 'psicologo'

export interface Usuario {
  id: string
  email: string
  nome: string
  role: RolePerfil
  ativo?: boolean
  createdAt?: string
}

export interface CriarUsuarioInput {
  email: string
  nome: string
  senha: string
  role: RolePerfil
}
