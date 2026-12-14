import { AUTH_MESSAGES } from '@favo/shared'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { ConfirmEmailPage } from './ConfirmEmailPage'

function renderPage(path = '/confirm-email?token=abc123') {
  return renderAt(path, '/confirm-email', <ConfirmEmailPage />)
}

describe('ConfirmEmailPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-4 · confirms the token of the link once and offers to sign in', async () => {
    // Arrange
    const confirm = vi
      .spyOn(authApi, 'confirmEmail')
      .mockResolvedValue({ result: 'confirmed', message: AUTH_MESSAGES.emailConfirmed })
    const { user } = renderPage()

    // Act
    await user.click(await screen.findByRole('link', { name: 'Entrar' }))

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent('/sign-in')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(confirm).toHaveBeenCalledWith('abc123')
  })

  it('AC-4 · shows that the e-mail was confirmed', async () => {
    // Arrange
    vi.spyOn(authApi, 'confirmEmail').mockResolvedValue({ result: 'confirmed', message: AUTH_MESSAGES.emailConfirmed })

    // Act
    renderPage()

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.emailConfirmed)).toBeInTheDocument()
  })

  it('AC-5 · shows that the link expired and leads to a new link', async () => {
    // Arrange
    vi.spyOn(authApi, 'confirmEmail').mockRejectedValue(
      new ApiRequestError(410, AUTH_MESSAGES.linkExpired, { result: 'expired', message: AUTH_MESSAGES.linkExpired }),
    )
    const { user } = renderPage()

    // Act
    await user.click(await screen.findByRole('link', { name: 'Enviar novo link' }))

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent('/resend-confirmation')
  })

  it('AC-5 · shows the message of an expired link', async () => {
    // Arrange
    vi.spyOn(authApi, 'confirmEmail').mockRejectedValue(
      new ApiRequestError(410, AUTH_MESSAGES.linkExpired, { result: 'expired', message: AUTH_MESSAGES.linkExpired }),
    )

    // Act
    renderPage()

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.linkExpired)).toBeInTheDocument()
  })

  it('AC-6 · shows that a link already used is not valid', async () => {
    // Arrange
    vi.spyOn(authApi, 'confirmEmail').mockRejectedValue(
      new ApiRequestError(400, AUTH_MESSAGES.linkInvalid, { result: 'invalid', message: AUTH_MESSAGES.linkInvalid }),
    )

    // Act
    renderPage()

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.linkInvalid)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Enviar novo link' })).not.toBeInTheDocument()
  })

  it('AC-6 · shows that a link without a token is not valid, without calling the API', async () => {
    // Arrange
    const confirm = vi.spyOn(authApi, 'confirmEmail')

    // Act
    renderPage('/confirm-email')

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.linkInvalid)).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()
  })
})
