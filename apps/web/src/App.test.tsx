import { SESSION_MESSAGES } from '@favo/shared'
import type { SessionResponse } from '@favo/shared'
import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, session } from '@/lib/api'
import { renderApp } from '@/test/render-app'

vi.mock('@/pages/Dashboard', async () => {
  const { useAuth } = await import('@/contexts/AuthContext')
  return {
    Dashboard: function FakeDashboard() {
      const { user, signOut } = useAuth()
      return (
        <div>
          <p>Painel de {user?.name}</p>
          <button type="button" onClick={() => void signOut()}>
            Sair
          </button>
        </div>
      )
    },
  }
})

const signedIn: SessionResponse = {
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: { id: 'u1', name: 'Ana Souza', email: 'ana.souza@exemplo.com', account: { id: 'a1', name: 'Ana Souza' } },
}

function refused(status: number, message: string, reason?: string) {
  return new ApiRequestError(status, message, { message, ...(reason ? { reason } : {}) })
}

async function signInWith(user: ReturnType<typeof renderApp>['user'], email = 'ana.souza@exemplo.com', password = 'Segura#2026') {
  if (email) await user.type(await screen.findByLabelText('E-mail'), email)
  if (password) await user.type(screen.getByLabelText('Senha'), password)
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('App · sign in and out', () => {
  beforeEach(() => {
    vi.spyOn(authApi, 'refresh').mockRejectedValue(refused(401, SESSION_MESSAGES.sessionExpired, 'no-session'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    session.clear()
  })

  it('AC-1 · signs in and opens / showing her name', async () => {
    // Arrange
    const signIn = vi.spyOn(authApi, 'signIn').mockResolvedValue(signedIn)
    const { user } = renderApp('/sign-in')

    // Act
    await signInWith(user)

    // Assert
    expect(await screen.findByText('Painel de Ana Souza')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
    expect(signIn).toHaveBeenCalledWith({ email: 'ana.souza@exemplo.com', password: 'Segura#2026' })
  })

  it('AC-3 · on reload keeps her signed in through the refresh, without asking for the password', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn)

    // Act
    renderApp('/')

    // Assert
    expect(await screen.findByText('Painel de Ana Souza')).toBeInTheDocument()
    expect(session.get()).toBe('token-acesso')
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('token-acesso')
  })

  it('AC-7 · opens the sign-in with the expired-session message when the session ended', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockRejectedValue(refused(401, SESSION_MESSAGES.sessionExpired, 'session-expired'))

    // Act
    renderApp('/')

    // Assert
    expect(await screen.findByText(SESSION_MESSAGES.sessionExpired)).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/sign-in')
  })

  it('AC-7 · shows no message to a browser that was not signed in', async () => {
    // Act
    renderApp('/')

    // Assert
    expect(await screen.findByLabelText('E-mail')).toBeInTheDocument()
    expect(screen.queryByText(SESSION_MESSAGES.sessionExpired)).not.toBeInTheDocument()
  })

  it('AC-8 · signs out, forgets the access token and opens the sign-in with a message', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn)
    const signOut = vi.spyOn(authApi, 'signOut').mockResolvedValue({})
    const { user } = renderApp('/')

    // Act
    await user.click(await screen.findByRole('button', { name: 'Sair' }))

    // Assert
    expect(await screen.findByText(SESSION_MESSAGES.signedOut)).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/sign-in')
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(session.get()).toBeNull()
  })

  it('AC-9 · sends a route that needs a session to the sign-in, keeping where to return', async () => {
    // Act
    renderApp('/dashboard')

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/sign-in?next=%2Fdashboard'))
  })

  it('AC-9 · after the sign-in opens the route the person asked for', async () => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockResolvedValue(signedIn)
    const { user } = renderApp('/sign-in?next=%2Fdashboard')

    // Act
    await signInWith(user)

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/dashboard$/))
  })

  it.each(['https://example.com', '//example.com', '/\\example.com'])('AC-9 · ignores the next %s and opens /', async (next) => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockResolvedValue(signedIn)
    const { user } = renderApp(`/sign-in?next=${encodeURIComponent(next)}`)

    // Act
    await signInWith(user)

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/))
  })

  it('AC-10 · shows the generic message, keeps the e-mail and clears the password', async () => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockRejectedValue(refused(401, SESSION_MESSAGES.wrongCredentials))
    const { user } = renderApp('/sign-in')

    // Act
    await signInWith(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(SESSION_MESSAGES.wrongCredentials)
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana.souza@exemplo.com')
    expect(screen.getByLabelText('Senha')).toHaveValue('')
  })

  it('AC-11 · shows that there were too many attempts', async () => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockRejectedValue(refused(429, SESSION_MESSAGES.tooManySignIns))
    const { user } = renderApp('/sign-in')

    // Act
    await signInWith(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(SESSION_MESSAGES.tooManySignIns)
  })

  it('AC-12 · asks to confirm the e-mail and links to a new confirmation link', async () => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockRejectedValue(refused(403, SESSION_MESSAGES.emailNotConfirmed, 'email-not-confirmed'))
    const { user } = renderApp('/sign-in')

    // Act
    await signInWith(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(SESSION_MESSAGES.emailNotConfirmed)
    expect(screen.getByRole('link', { name: 'Enviar novo link' })).toHaveAttribute('href', '/resend-confirmation')
  })

  it('AC-13 · says that the account is deactivated', async () => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockRejectedValue(refused(403, SESSION_MESSAGES.accountDeactivated, 'account-deactivated'))
    const { user } = renderApp('/sign-in')

    // Act
    await signInWith(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(SESSION_MESSAGES.accountDeactivated)
    expect(screen.queryByRole('link', { name: 'Enviar novo link' })).not.toBeInTheDocument()
  })

  it('AC-15 · asks for the e-mail and the password without calling the API', async () => {
    // Arrange
    const signIn = vi.spyOn(authApi, 'signIn')
    const { user } = renderApp('/sign-in')

    // Act
    await signInWith(user, 'ana.souza@exemplo.com', '')

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(SESSION_MESSAGES.missingCredentials)
    expect(signIn).not.toHaveBeenCalled()
  })
})
