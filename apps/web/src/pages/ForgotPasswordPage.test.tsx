import { AUTH_MESSAGES, PASSWORD_RESET_MESSAGES, SIGN_UP_MESSAGES, TOO_MANY_ATTEMPTS } from '@favo/shared'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { ForgotPasswordPage } from './ForgotPasswordPage'

const EMAIL = 'ana.souza@exemplo.com'

function renderPage() {
  return renderAt('/forgot-password', '/forgot-password', <ForgotPasswordPage />)
}

describe('ForgotPasswordPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-1 · asks for the link and shows the answer that names the e-mail', async () => {
    // Arrange
    const forgot = vi
      .spyOn(authApi, 'forgotPassword')
      .mockResolvedValue({ message: PASSWORD_RESET_MESSAGES.sent(EMAIL) })
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), EMAIL)

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))

    // Assert
    expect(await screen.findByText(PASSWORD_RESET_MESSAGES.sent(EMAIL))).toBeInTheDocument()
    expect(forgot).toHaveBeenCalledWith(EMAIL)
  })

  it('#170 · the answer that takes the place of the form gets the focus', async () => {
    // Arrange
    vi.spyOn(authApi, 'forgotPassword').mockResolvedValue({ message: PASSWORD_RESET_MESSAGES.sent(EMAIL) })
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), EMAIL)

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))

    // Assert
    expect(await screen.findByText(PASSWORD_RESET_MESSAGES.sent(EMAIL))).toHaveFocus()
  })

  it('shows the message of an invalid e-mail without calling the API', async () => {
    // Arrange
    const forgot = vi.spyOn(authApi, 'forgotPassword')
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), 'ana@')

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))

    // Assert
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.email)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(forgot).not.toHaveBeenCalled()
  })

  it('shows under the e-mail the message the API answered with 400', async () => {
    // Arrange
    vi.spyOn(authApi, 'forgotPassword').mockRejectedValue(
      new ApiRequestError(400, AUTH_MESSAGES.invalidData, { message: AUTH_MESSAGES.invalidData, fields: { email: SIGN_UP_MESSAGES.email } }),
    )
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), EMAIL)

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.email)
  })

  it('AC-9 · shows that there were too many attempts', async () => {
    // Arrange
    vi.spyOn(authApi, 'forgotPassword').mockRejectedValue(
      new ApiRequestError(429, TOO_MANY_ATTEMPTS, { message: TOO_MANY_ATTEMPTS }),
    )
    const { user } = renderPage()
    await user.type(screen.getByLabelText('E-mail'), EMAIL)

    // Act
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(TOO_MANY_ATTEMPTS)
  })
})
