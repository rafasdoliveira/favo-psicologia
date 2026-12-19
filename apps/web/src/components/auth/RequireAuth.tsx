import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

/** A route that needs a session: without one, the sign-in, keeping where to return (SPEC-002, AC-9). */
export function RequireAuth({ children }: Readonly<{ children: ReactNode }>) {
  const { user, sessionEnded } = useAuth()
  const location = useLocation()
  if (user) return children
  // A session that just ended (sign-out, expiry) keeps no next: the next person must not land on the
  // previous one's page (AC-8)
  if (sessionEnded) return <Navigate to="/sign-in" replace />
  // The slashes stay readable (/sign-in?next=/patients); the rest is encoded
  const next = encodeURIComponent(location.pathname + location.search).replace(/%2F/g, '/')
  return <Navigate to={`/sign-in?next=${next}`} replace />
}
