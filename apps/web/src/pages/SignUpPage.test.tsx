import { AUTH_MESSAGES, SIGN_UP_MESSAGES, TOO_MANY_ATTEMPTS } from '@favo/shared'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { SignUpPage } from './SignUpPage'

function renderPage() {
  return renderAt('/sign-up', '/sign-up', <SignUpPage />)
}

async function fillIn(user: ReturnType<typeof renderPage>['user'], values: Partial<Record<string, string>> = {}) {
  const data = { name: 'Ana Souza', crp: '06/123456', email: 'ana.souza@exemplo.com', password: 'Segura#2026', ...values }
  if (data.name) await user.type(screen.getByLabelText('Nome completo'), data.name)
  if (data.crp) await user.type(screen.getByLabelText('CRP'), data.crp)
  if (data.email) await user.type(screen.getByLabelText('E-mail'), data.email)
  if (data.password) await user.type(screen.getByLabelText('Senha'), data.password)
}

function apiError(status: number, body: { message: string; fields?: Record<string, string> }) {
  return new ApiRequestError(status, body.message, body)
}

describe('SignUpPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-1 · sends the form and shows that the confirmation link was sent', async () => {
    // Arrange
    const signUp = vi
      .spyOn(authApi, 'signUp')
      .mockResolvedValue({ message: AUTH_MESSAGES.signUpSent('ana.souza@exemplo.com') })
    const { user } = renderPage()
    await fillIn(user)
    await user.click(screen.getByRole('checkbox', { name: /Li e aceito os Termos de Uso e a Política de Privacidade/ }))

    // Act
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.signUpSent('ana.souza@exemplo.com'))).toBeInTheDocument()
    expect(signUp).toHaveBeenCalledWith({
      name: 'Ana Souza',
      crp: '06/123456',
      email: 'ana.souza@exemplo.com',
      password: 'Segura#2026',
      acceptedTerms: true,
    })
  })

  it('AC-1 · links the terms of use and the privacy policy', () => {
    // Act
    renderPage()

    // Assert
    expect(screen.getByRole('link', { name: 'Termos de Uso' })).toHaveAttribute('href', '/terms')
    expect(screen.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute('href', '/privacy')
  })

  it('AC-11 · shows the message under each invalid field, keeps what was typed but the password and sends nothing', async () => {
    // Arrange
    const signUp = vi.spyOn(authApi, 'signUp')
    const { user } = renderPage()
    await fillIn(user, { name: 'Al', crp: '25/1234', email: 'ana@', password: 'fraca' })

    // Act
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    // Assert
    expect(screen.getByLabelText('Nome completo')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.name)
    expect(screen.getByLabelText('CRP')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.crp)
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.email)
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.password)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(screen.getByText(SIGN_UP_MESSAGES.acceptedTerms)).toBeInTheDocument()
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Al')
    expect(screen.getByLabelText('CRP')).toHaveValue('25/1234')
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@')
    expect(screen.getByLabelText('Senha')).toHaveValue('')
    expect(signUp).not.toHaveBeenCalled()
  })

  it('#170 · announces the refusal again when it is the same', async () => {
    // Arrange
    const { user } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
    const first = screen.getByRole('alert')

    // Act
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    // Assert
    expect(first).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('#170 · the answer that takes the place of the form gets the focus', async () => {
    // Arrange
    vi.spyOn(authApi, 'signUp').mockResolvedValue({ message: AUTH_MESSAGES.signUpSent('ana.souza@exemplo.com') })
    const { user } = renderPage()
    await fillIn(user)
    await user.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))

    // Act
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.signUpSent('ana.souza@exemplo.com'))).toHaveFocus()
  })

  it('AC-11 · shows under each field the messages the API answered with 400', async () => {
    // Arrange
    vi.spyOn(authApi, 'signUp').mockRejectedValue(
      apiError(400, { message: AUTH_MESSAGES.invalidData, fields: { email: SIGN_UP_MESSAGES.email } }),
    )
    const { user } = renderPage()
    await fillIn(user)
    await user.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))

    // Act
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    // Assert
    expect(await screen.findByLabelText('E-mail')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.email)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(screen.getByLabelText('Senha')).toHaveValue('')
  })

  it('AC-9 · shows under the CRP field that the CRP is already registered', async () => {
    // Arrange
    vi.spyOn(authApi, 'signUp').mockRejectedValue(
      apiError(409, { message: SIGN_UP_MESSAGES.crpTaken, fields: { crp: SIGN_UP_MESSAGES.crpTaken } }),
    )
    const { user } = renderPage()
    await fillIn(user)
    await user.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))

    // Act
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    // Assert
    expect(await screen.findByLabelText('CRP')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.crpTaken)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
  })

  it('AC-12 · shows that there were too many attempts', async () => {
    // Arrange
    vi.spyOn(authApi, 'signUp').mockRejectedValue(apiError(429, { message: TOO_MANY_ATTEMPTS }))
    const { user } = renderPage()
    await fillIn(user)
    await user.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))

    // Act
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(TOO_MANY_ATTEMPTS)
  })

  it('#131 · shows what the password still needs while she types', async () => {
    // Arrange
    const { user } = renderPage()

    // Act
    await user.type(screen.getByLabelText('Senha'), 'Segura2026')

    // Assert
    expect(screen.getByText('Número')).toHaveTextContent('Número: atendido.')
    expect(screen.getByText('Caractere especial')).toHaveTextContent('Caractere especial: falta.')
  })
})
