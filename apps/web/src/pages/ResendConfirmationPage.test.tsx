import { AUTH_MESSAGES, SIGN_UP_MESSAGES, TOO_MANY_ATTEMPTS } from '@favo/shared'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { ResendConfirmationPage } from './ResendConfirmationPage'

function renderPage() {
  return renderAt('/resend-confirmation', '/resend-confirmation', <ResendConfirmationPage />)
}

describe('ResendConfirmationPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-7 · asks for a new link and shows the same answer whether or not there is an account', async () => {
    // Arrange
    const resend = vi
      .spyOn(authApi, 'resendConfirmation')
      .mockResolvedValue({ message: AUTH_MESSAGES.resendSent('ana.souza@exemplo.com') })
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), 'ana.souza@exemplo.com')

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar novo link' }))

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.resendSent('ana.souza@exemplo.com'))).toBeInTheDocument()
    expect(resend).toHaveBeenCalledWith('ana.souza@exemplo.com')
  })

  it('#170 · the answer that takes the place of the form gets the focus', async () => {
    // Arrange
    vi.spyOn(authApi, 'resendConfirmation').mockResolvedValue({ message: AUTH_MESSAGES.resendSent('ana.souza@exemplo.com') })
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), 'ana.souza@exemplo.com')

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar novo link' }))

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.resendSent('ana.souza@exemplo.com'))).toHaveFocus()
  })

  it('shows the message of an invalid e-mail without calling the API', async () => {
    // Arrange
    const resend = vi.spyOn(authApi, 'resendConfirmation')
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), 'ana@')

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar novo link' }))

    // Assert
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.email)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(resend).not.toHaveBeenCalled()
  })

  it('shows under the e-mail the message the API answered with 400', async () => {
    // Arrange
    vi.spyOn(authApi, 'resendConfirmation').mockRejectedValue(
      new ApiRequestError(400, AUTH_MESSAGES.invalidData, {
        message: AUTH_MESSAGES.invalidData,
        fields: { email: SIGN_UP_MESSAGES.email },
      }),
    )
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), 'ana.souza@exemplo.com')

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar novo link' }))

    // Assert
    expect(await screen.findByLabelText('E-mail')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.email)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
  })

  it('AC-12 · shows that there were too many attempts', async () => {
    // Arrange
    vi.spyOn(authApi, 'resendConfirmation').mockRejectedValue(
      new ApiRequestError(429, TOO_MANY_ATTEMPTS, { message: TOO_MANY_ATTEMPTS }),
    )
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), 'ana.souza@exemplo.com')

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar novo link' }))

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(TOO_MANY_ATTEMPTS)
  })
})
