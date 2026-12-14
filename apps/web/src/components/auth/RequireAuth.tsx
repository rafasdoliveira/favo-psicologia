import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

/** A route that needs a session: without one, the sign-in, keeping where to return (SPEC-002, AC-9). */
export function RequireAuth({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/sign-in?next=${next}`} replace />
  }
  return children
}
