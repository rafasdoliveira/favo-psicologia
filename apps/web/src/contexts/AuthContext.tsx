import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Usuario } from '@/types/usuario'
import { API_BASE_URL } from '@/lib/api'

interface AuthContextValue {
  usuario: Usuario | null
  isAdmin: boolean
  isLoading: boolean
  login: (email: string, senha: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}

export function AuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const queryClient = useQueryClient()
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [isLoading, setIsLoading] = useState(() => !!localStorage.getItem('psycho:token'))

  const logout = useCallback(() => {
    localStorage.removeItem('psycho:token')
    setUsuario(null)
    queryClient.clear()
  }, [queryClient])

  // Valida o token salvo ao montar o app
  useEffect(() => {
    const token = localStorage.getItem('psycho:token')
    if (!token) { setIsLoading(false); return }

    fetch(`${API_BASE_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : Promise.reject(new Error('Token inválido')))
      .then(({ usuario: u }: { usuario: Usuario }) => setUsuario(u))
      .catch(() => logout())
      .finally(() => setIsLoading(false))
  }, [logout])

  // Escuta o evento global disparado por apiFetch ao receber 401
  useEffect(() => {
    const handle = () => logout()
    window.addEventListener('psycho:logout', handle)
    return () => window.removeEventListener('psycho:logout', handle)
  }, [logout])

  const login = async (email: string, senha: string) => {
    const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha }),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.erro ?? 'Erro ao fazer login')
    localStorage.setItem('psycho:token', json.token)
    setUsuario(json.usuario as Usuario)
  }

  const value = useMemo(
    () => ({ usuario, isAdmin: usuario?.role === 'admin', isLoading, login, logout }),
    [usuario, isLoading, login, logout]
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
