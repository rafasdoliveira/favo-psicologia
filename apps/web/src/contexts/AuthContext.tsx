import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { SESSION_MESSAGES } from '@favo/shared'
import type { SessionUser, SignInInput } from '@favo/shared'
import { ApiRequestError, authApi, refreshSession, session, SESSION_EXPIRED_EVENT } from '@/lib/api'
import { dismissNotices } from '@/components/ui/sonner'

interface AuthContextValue {
  user: SessionUser | null
  /** Chooses the screens only: who may do what is decided by the API (SPEC-014). */
  isAdmin: boolean
  isLoading: boolean
  /** A message for the sign-in screen: the session expired or the person signed out. */
  notice: string | null
  signIn: (input: SignInInput) => Promise<void>
  /** Rejects, keeping the session, when the API could not end it. */
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

export function AuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [user, setUser] = useState<SessionUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)

  // Straight to /sign-in, without a next: on a shared computer the next person must not land on the
  // previous one's page (AC-8)
  const forget = useCallback(
    (message: string | null) => {
      session.clear()
      dismissNotices()
      setUser(null)
      setNotice(message)
      queryClient.clear()
      navigate('/sign-in', { replace: true })
    },
    [queryClient, navigate],
  )

  // A reload or a new tab gets a new access token from the refresh cookie (AC-3)
  useEffect(() => {
    refreshSession()
      .then((response) => setUser(response.user))
      .catch((error: unknown) => {
        const ended = error instanceof ApiRequestError && error.body.reason === 'session-expired'
        if (ended) setNotice(SESSION_MESSAGES.sessionExpired)
      })
      .finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    const handle = () => forget(SESSION_MESSAGES.sessionExpired)
    window.addEventListener(SESSION_EXPIRED_EVENT, handle)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handle)
  }, [forget])

  const signIn = useCallback(async (input: SignInInput) => {
    const response = await authApi.signIn(input)
    session.set(response.accessToken)
    setNotice(null)
    setUser(response.user)
  }, [])

  const signOut = useCallback(async () => {
    try {
      await authApi.signOut()
    } catch (error) {
      // Signing out only on screen would leave the cookie working for whoever uses the browser next
      if (!(error instanceof ApiRequestError && error.status === 401)) throw error
    }
    forget(SESSION_MESSAGES.signedOut)
  }, [forget])

  const value = useMemo(
    () => ({ user, isAdmin: user?.platformAdmin ?? false, isLoading, notice, signIn, signOut }),
    [user, isLoading, notice, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
