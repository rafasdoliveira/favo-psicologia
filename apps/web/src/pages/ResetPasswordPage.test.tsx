import { AUTH_MESSAGES, PASSWORD_RESET_MESSAGES, SIGN_UP_MESSAGES } from '@favo/shared'
import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { ResetPasswordPage } from './ResetPasswordPage'

const NEW_PASSWORD = 'Nova#Senha2026'

function renderPage(path = '/reset-password?token=token-do-link') {
  return renderAt(path, '/reset-password', <ResetPasswordPage />)
}

async function typePasswords(user: ReturnType<typeof renderPage>['user'], password: string, confirmation = password) {
  await user.type(screen.getByLabelText('Nova senha'), password)
  await user.type(screen.getByLabelText('Repita a nova senha'), confirmation)
  await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
}

describe('ResetPasswordPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-3 · sends the token and the new password, then opens /sign-in', async () => {
    // Arrange
    const reset = vi
      .spyOn(authApi, 'resetPassword')
      .mockResolvedValue({ message: PASSWORD_RESET_MESSAGES.passwordChanged })
    const { user } = renderPage()

    // Act
    await typePasswords(user, NEW_PASSWORD)

    // Assert
    expect(reset).toHaveBeenCalledWith({ token: 'token-do-link', password: NEW_PASSWORD, confirmation: NEW_PASSWORD })
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/sign-in'))
  })

  it('AC-6 · shows that the link expired, with the button for a new link', async () => {
    // Arrange
    vi.spyOn(authApi, 'resetPassword').mockRejectedValue(
      new ApiRequestError(410, PASSWORD_RESET_MESSAGES.linkExpired, {
        result: 'expired',
        message: PASSWORD_RESET_MESSAGES.linkExpired,
      }),
    )
    const { user } = renderPage()

    // Act
    await typePasswords(user, NEW_PASSWORD)

    // Assert
    expect(await screen.findByText(PASSWORD_RESET_MESSAGES.linkExpired)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir novo link' })).toHaveAttribute('href', '/forgot-password')
    expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument()
  })

  it('AC-7 · shows that the link is not valid, with the button for a new link', async () => {
    // Arrange
    vi.spyOn(authApi, 'resetPassword').mockRejectedValue(
      new ApiRequestError(400, PASSWORD_RESET_MESSAGES.linkInvalid, {
        result: 'invalid',
        message: PASSWORD_RESET_MESSAGES.linkInvalid,
      }),
    )
    const { user } = renderPage()

    // Act
    await typePasswords(user, NEW_PASSWORD)

    // Assert
    expect(await screen.findByText(PASSWORD_RESET_MESSAGES.linkInvalid)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir novo link' })).toHaveAttribute('href', '/forgot-password')
  })

  it('#170 · the link refused, which takes the place of the form, gets the focus', async () => {
    // Arrange
    const message = PASSWORD_RESET_MESSAGES.linkExpired
    vi.spyOn(authApi, 'resetPassword').mockRejectedValue(new ApiRequestError(410, message, { result: 'expired', message }))
    const { user } = renderPage()

    // Act
    await typePasswords(user, NEW_PASSWORD)

    // Assert
    expect(await screen.findByText(message)).toHaveFocus()
  })

  it('AC-7 · shows that a link without a token is not valid as soon as it opens', () => {
    // Act
    renderPage('/reset-password')

    // Assert
    expect(screen.getByText(PASSWORD_RESET_MESSAGES.linkInvalid)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir novo link' })).toBeInTheDocument()
  })

  it('AC-7 · shows that a link with a mangled token is not valid, instead of asking to fix the fields', async () => {
    // Arrange
    const reset = vi.spyOn(authApi, 'resetPassword')
    const { user } = renderPage(`/reset-password?token=${'a'.repeat(513)}`)

    // Act
    await typePasswords(user, NEW_PASSWORD)

    // Assert
    expect(screen.getByRole('alert')).toHaveTextContent(PASSWORD_RESET_MESSAGES.linkInvalid)
    expect(screen.getByRole('link', { name: 'Pedir novo link' })).toBeInTheDocument()
    expect(reset).not.toHaveBeenCalled()
  })

  it('AC-8 · shows the password rule and clears both fields, without calling the API', async () => {
    // Arrange
    const reset = vi.spyOn(authApi, 'resetPassword')
    const { user } = renderPage()

    // Act
    await typePasswords(user, 'fraca')

    // Assert
    expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.password)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(screen.getByLabelText('Nova senha')).toHaveValue('')
    expect(screen.getByLabelText('Repita a nova senha')).toHaveValue('')
    expect(reset).not.toHaveBeenCalled()
  })

  it('AC-8 · shows that the passwords differ and clears both fields', async () => {
    // Arrange
    const reset = vi.spyOn(authApi, 'resetPassword')
    const { user } = renderPage()

    // Act
    await typePasswords(user, NEW_PASSWORD, 'Outra#Senha2026')

    // Assert
    expect(screen.getByLabelText('Repita a nova senha')).toHaveAccessibleDescription(PASSWORD_RESET_MESSAGES.mismatch)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(screen.getByLabelText('Nova senha')).toHaveValue('')
    expect(reset).not.toHaveBeenCalled()
  })

  it('AC-8 · shows under the field the message the API answered with 400', async () => {
    // Arrange
    vi.spyOn(authApi, 'resetPassword').mockRejectedValue(
      new ApiRequestError(400, AUTH_MESSAGES.invalidData, {
        message: AUTH_MESSAGES.invalidData,
        fields: { password: SIGN_UP_MESSAGES.password },
      }),
    )
    const { user } = renderPage()

    // Act
    await typePasswords(user, NEW_PASSWORD)

    // Assert
    expect(await screen.findByLabelText('Nova senha')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.password)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(screen.getByLabelText('Nova senha')).toHaveValue('')
  })

  it('#131 · shows what the password still needs while she types', async () => {
    // Arrange
    const { user } = renderPage()

    // Act
    await user.type(screen.getByLabelText('Nova senha'), 'Segura2026')

    // Assert
    expect(screen.getByText('Número')).toHaveTextContent('Número: atendido.')
    expect(screen.getByText('Caractere especial')).toHaveTextContent('Caractere especial: falta.')
  })
})
