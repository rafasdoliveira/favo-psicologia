import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { SESSION_MESSAGES } from '@favo/shared'
import type { SessionUser, SignInInput } from '@favo/shared'
import { ApiRequestError, authApi, refreshSession, session, SESSION_EXPIRED_EVENT } from '@/lib/api'
import { dismissNotices, notifyInfo, notifyWarning } from '@/components/ui/sonner'

// Every request that waited on the refresh that failed tells that the session ended: one toast says it for all
const SESSION_ENDED = 'session-ended'

interface AuthContextValue {
  user: SessionUser | null
  /** Chooses the screens only: who may do what is decided by the API (SPEC-014). */
  isAdmin: boolean
  isLoading: boolean
  /** The session expired or the person signed out, which the sign-in announced in a toast. */
  sessionEnded: boolean
  signIn: (input: SignInInput) => Promise<void>
  /** Rejects, keeping the session, when the API could not end it. */
  signOut: () => Promise<void>
  /** She corrected her data (SPEC-018): the menu shows it without signing in again. */
  rename: (names: { name: string; accountName: string }) => void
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
  const [sessionEnded, setSessionEnded] = useState(false)

  // Straight to /sign-in, without a next: on a shared computer the next person must not land on the
  // previous one's page (AC-8)
  const forget = useCallback(
    (announce: (message: string, id: string) => void, message: string) => {
      session.clear()
      dismissNotices()
      setUser(null)
      setSessionEnded(true)
      queryClient.clear()
      navigate('/sign-in', { replace: true })
      announce(message, SESSION_ENDED)
    },
    [queryClient, navigate],
  )

  // A reload or a new tab gets a new access token from the refresh cookie (AC-3)
  useEffect(() => {
    refreshSession()
      .then((response) => setUser(response.user))
      .catch((error: unknown) => {
        const ended = error instanceof ApiRequestError && error.body.reason === 'session-expired'
        if (!ended) return
        setSessionEnded(true)
        notifyWarning(SESSION_MESSAGES.sessionExpired, SESSION_ENDED)
      })
      .finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    const handle = () => forget(notifyWarning, SESSION_MESSAGES.sessionExpired)
    window.addEventListener(SESSION_EXPIRED_EVENT, handle)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handle)
  }, [forget])

  const signIn = useCallback(async (input: SignInInput) => {
    const response = await authApi.signIn(input)
    session.set(response.accessToken)
    dismissNotices()
    setSessionEnded(false)
    setUser(response.user)
  }, [])

  const signOut = useCallback(async () => {
    try {
      await authApi.signOut()
    } catch (error) {
      // Signing out only on screen would leave the cookie working for whoever uses the browser next
      if (!(error instanceof ApiRequestError && error.status === 401)) throw error
    }
    forget(notifyInfo, SESSION_MESSAGES.signedOut)
  }, [forget])

  const rename = useCallback(({ name, accountName }: { name: string; accountName: string }) => {
    setUser((current) => current && { ...current, name, account: current.account && { ...current.account, name: accountName } })
  }, [])

  const value = useMemo(
    () => ({ user, isAdmin: user?.platformAdmin ?? false, isLoading, sessionEnded, signIn, signOut, rename }),
    [user, isLoading, sessionEnded, signIn, signOut, rename],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
