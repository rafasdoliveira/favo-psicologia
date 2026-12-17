import { SESSION_MESSAGES } from '@favo/shared'
import { screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, patientsApi, platformAccountsApi, session } from '@/lib/api'
import { renderApp } from '@/test/render-app'
import { accountList } from './fixtures'

afterEach(() => {
  vi.restoreAllMocks()
  session.clear()
})

it.each(['/patients', '/patients/p1/anamnesis', '/support'])('SPEC-014 AC-12 · an admin who signs in with the next %s goes to the accounts', async (next) => {
  // Arrange
  const message = SESSION_MESSAGES.sessionExpired
  vi.spyOn(authApi, 'refresh').mockRejectedValue(new ApiRequestError(401, message, { message, reason: 'no-session' }))
  vi.spyOn(authApi, 'signIn').mockResolvedValue({
    accessToken: 'token-acesso',
    expiresIn: 900,
    user: { id: 'u9', name: 'Rita Alves', email: 'rita.alves@exemplo.com', platformAdmin: true, account: null },
  })
  vi.spyOn(platformAccountsApi, 'list').mockResolvedValue(accountList())
  const patients = vi.spyOn(patientsApi, 'list')
  const { user } = renderApp(`/sign-in?next=${next}`)
  await user.type(await screen.findByLabelText('E-mail'), 'rita.alves@exemplo.com')
  await user.type(screen.getByLabelText('Senha'), 'Segura#2026')

  // Act
  await user.click(screen.getByRole('button', { name: 'Entrar' }))

  // Assert
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/admin\/accounts$/))
  expect(patients).not.toHaveBeenCalled()
})
