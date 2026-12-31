import { PASSWORD_RESET_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import type { SessionResponse } from '@favo/shared'
import { act, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, authorizedFetch, session, SESSION_EXPIRED_EVENT } from '@/lib/api'
import { renderApp } from '@/test/render-app'
import { findToast } from '@/test/toast'

// The real dashboard would load the screens; a stand-in keeps its real menu
vi.mock('@/pages/Dashboard', async () => {
  const { useAuth } = await import('@/contexts/AuthContext')
  const { SideMenu } = await import('@/components/AppMenu')
  const { SignOutFailure, useSignOut } = await import('@/components/SignOut')
  return {
    Dashboard: function StandInDashboard() {
      const { user } = useAuth()
      const signOut = useSignOut()
      return (
        <>
          <SideMenu current="/schedule" onSignOut={signOut.confirm} />
          {signOut.failed && <SignOutFailure />}
          <p>Painel de {user?.name}</p>
        </>
      )
    },
  }
})

const signedIn: SessionResponse = {
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: { id: 'u1', name: 'Ana Souza', email: 'ana.souza@exemplo.com', platformAdmin: false, account: { id: 'a1', name: 'Ana Souza', features: { seesPatients: true, subletsRooms: false } } },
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

  it('SPEC-014 AC-1 · signs in a platform admin with the menu of the admin', async () => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockResolvedValue({ ...signedIn, user: { ...signedIn.user, platformAdmin: true, account: null } })
    const { user } = renderApp('/sign-in')

    // Act
    await signInWith(user)

    // Assert
    expect(await screen.findByRole('link', { name: 'Contas' })).toBeInTheDocument()
    expect(screen.getByText('Plataforma')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Pacientes' })).not.toBeInTheDocument()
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
    expect(await findToast(SESSION_MESSAGES.sessionExpired)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/sign-in'))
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

    await user.click(await screen.findByTitle('Sair'))

    // Act
    await user.click(await screen.findByRole('button', { name: 'Sair' }))

    // Assert
    expect(await findToast(SESSION_MESSAGES.signedOut)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/sign-in$/))
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(session.get()).toBeNull()
  })

  it('AC-8 · keeps the session and says so when signing out fails', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn)
    vi.spyOn(authApi, 'signOut').mockRejectedValue(new ApiRequestError(0, 'x', { message: 'x' }))
    const { user } = renderApp('/')
    await user.click(await screen.findByTitle('Sair'))

    // Act
    await user.click(await screen.findByRole('button', { name: 'Sair' }))

    // Assert
    expect(await screen.findByText('Não foi possível sair. Verifique sua conexão e tente de novo.')).toBeInTheDocument()
    expect(screen.getByText('Painel de Ana Souza')).toBeInTheDocument()
    expect(session.get()).toBe('token-acesso')
  })

  it('AC-9 · sends a route that needs a session to the sign-in, keeping where to return', async () => {
    // Act
    renderApp('/patients')

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/sign-in\?next=\/patients$/))
  })

  it('AC-9 · after the sign-in opens the route the person asked for', async () => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockResolvedValue(signedIn)
    const { user } = renderApp('/sign-in?next=/patients')

    // Act
    await signInWith(user)

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/patients$/))
  })

  it.each(['https://example.com', '//example.com', '/\\example.com', '/\t/example.com', '/\n/example.com'])('AC-9 · ignores the next %s and opens /', async (next) => {
    // Arrange
    vi.spyOn(authApi, 'signIn').mockResolvedValue(signedIn)
    const { user } = renderApp(`/sign-in?next=${encodeURIComponent(next)}`)

    // Act
    await signInWith(user)

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/))
  })

  it('AC-14 · opens the sign-in when the session ends during use', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh')
      .mockResolvedValueOnce(signedIn)
      .mockRejectedValue(refused(401, SESSION_MESSAGES.sessionExpired, 'session-expired'))
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 401 }))
    renderApp('/patients')
    await screen.findByText('Painel de Ana Souza')

    // Act
    await act(() => authorizedFetch('/api/pacientes'))

    // Assert
    expect(await findToast(SESSION_MESSAGES.sessionExpired)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/sign-in$/))
  })

  it('#129 · warns once that the session ended, however many requests found it out', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn)
    renderApp('/')
    await screen.findByText('Painel de Ana Souza')

    // Act
    act(() => {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    })

    // Assert
    await findToast(SESSION_MESSAGES.sessionExpired)
    expect(screen.getAllByText(SESSION_MESSAGES.sessionExpired)).toHaveLength(1)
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

  it('#129 · a new attempt takes away the notice of the sign-out, which would read as its result', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn)
    vi.spyOn(authApi, 'signOut').mockResolvedValue({})
    vi.spyOn(authApi, 'signIn').mockRejectedValue(refused(401, SESSION_MESSAGES.wrongCredentials))
    const { user } = renderApp('/')
    await user.click(await screen.findByTitle('Sair'))
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    await findToast(SESSION_MESSAGES.signedOut)

    // Act
    await signInWith(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(SESSION_MESSAGES.wrongCredentials)
    await waitFor(() => expect(screen.queryByText(SESSION_MESSAGES.signedOut)).not.toBeInTheDocument())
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

describe('App · schedule', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-21 · the schedule without a session opens the sign-in, keeping where to return', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockRejectedValue(refused(401, SESSION_MESSAGES.sessionExpired, 'no-session'))

    // Act
    renderApp('/schedule')

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/sign-in\?next=\/schedule$/))
  })
})

describe('App · finances', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('SPEC-008 AC-20 · the finances without a session open the sign-in, keeping where to return', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockRejectedValue(refused(401, SESSION_MESSAGES.sessionExpired, 'no-session'))

    // Act
    renderApp('/finances')

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/sign-in\?next=\/finances$/))
  })
})

describe('App · anamnesis', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('SPEC-009 AC-20 · the anamnesis without a session opens the sign-in, keeping where to return', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockRejectedValue(refused(401, SESSION_MESSAGES.sessionExpired, 'no-session'))

    // Act
    renderApp('/patients/p1/anamnesis')

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/sign-in\?next=\/patients\/p1\/anamnesis$/))
  })
})

describe('App · patients', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-16 · a patient page without a session opens the sign-in, keeping where to return', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockRejectedValue(refused(401, SESSION_MESSAGES.sessionExpired, 'no-session'))

    // Act
    renderApp('/patients/p1')

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/sign-in\?next=\/patients\/p1$/))
  })
})

describe('App · reset a forgotten password', () => {
  beforeEach(() => {
    vi.spyOn(authApi, 'refresh').mockRejectedValue(refused(401, SESSION_MESSAGES.sessionExpired, 'no-session'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-1 · the sign-in leads to /forgot-password through "Esqueci minha senha"', async () => {
    // Arrange
    const { user } = renderApp('/sign-in')

    // Act
    await user.click(await screen.findByRole('link', { name: 'Esqueci minha senha' }))

    // Assert
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/forgot-password$/)
  })

  it('AC-3 · after the new password, the sign-in says that it changed', async () => {
    // Arrange
    vi.spyOn(authApi, 'resetPassword').mockResolvedValue({ message: PASSWORD_RESET_MESSAGES.passwordChanged })
    const { user } = renderApp('/reset-password?token=token-do-link')
    await user.type(await screen.findByLabelText('Nova senha'), 'Nova#Senha2026')
    await user.type(screen.getByLabelText('Repita a nova senha'), 'Nova#Senha2026')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }))

    // Assert
    expect(await findToast(PASSWORD_RESET_MESSAGES.passwordChanged)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/sign-in$/))
  })
})
