import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { SESSION_MESSAGES } from '@favo/shared'
import type { SessionUser, SignInInput } from '@favo/shared'
import { ApiRequestError, authApi, refreshSession, session, SESSION_EXPIRED_EVENT } from '@/lib/api'

interface AuthContextValue {
  user: SessionUser | null
  /** Platform admin screens come with US-008; until then every signed-in person is a psychologist. */
  isAdmin: boolean
  isLoading: boolean
  /** A message for the sign-in screen: the session expired or the person signed out. */
  notice: string | null
  signIn: (input: SignInInput) => Promise<void>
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
  const [user, setUser] = useState<SessionUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)

  const forget = useCallback(
    (message: string | null) => {
      session.clear()
      setUser(null)
      setNotice(message)
      queryClient.clear()
    },
    [queryClient],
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
    } finally {
      forget(SESSION_MESSAGES.signedOut)
    }
  }, [forget])

  const value = useMemo(
    () => ({ user, isAdmin: false, isLoading, notice, signIn, signOut }),
    [user, isLoading, notice, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
