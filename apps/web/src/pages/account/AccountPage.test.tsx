import { ACCOUNT_FEATURES_MESSAGES, ACCOUNT_MESSAGES, AUTH_MESSAGES, PASSWORD_RESET_MESSAGES, SESSION_MESSAGES, SIGN_UP_MESSAGES } from '@favo/shared'
import type { MyAccount, SessionResponse } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi, authApi, homeApi, myAccountApi, platformAccountsApi, session, supportTicketsApi } from '@/lib/api'
import { fiscalDataApi } from '@/lib/receipts-api'
import { BUSY, NOW } from '@/pages/home/fixtures'
import { renderApp } from '@/test/render-app'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'

const ACCOUNT: MyAccount = {
  name: 'Ana Souza',
  email: 'ana.souza@exemplo.com',
  crp: '06/012345',
  accountName: 'Ana Souza',
  role: 'owner',
  // 23:30 of the day before in Brasília
  createdAt: '2026-12-15T02:30:00.000Z',
  termsAcceptedAt: '2026-12-14T13:30:00.000Z',
  termsVersion: '2026-12-14',
  document: null,
  features: { seesPatients: true, subletsRooms: false },
}
const SIGNED_IN: SessionResponse = {
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: { id: 'u1', name: 'Ana Souza', email: ACCOUNT.email, platformAdmin: false, account: { id: 'a1', name: 'Ana Souza', features: { seesPatients: true, subletsRooms: false } } },
}
const PASSWORDS = { currentPassword: 'Antiga#2026', password: 'Nova#Senha2026', confirmation: 'Nova#Senha2026' }
const OFFLINE = new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })
const FAILURES = [
  ['a network failure', OFFLINE],
  ['a 500', new ApiRequestError(500, 'Internal', { message: 'Internal' })],
] as const

function refusedFields(fields: Record<string, string>) {
  return new ApiRequestError(400, AUTH_MESSAGES.invalidData, { message: AUTH_MESSAGES.invalidData, fields })
}

async function openAccount(account: Partial<MyAccount> = {}) {
  vi.spyOn(myAccountApi, 'get').mockResolvedValue({ ...ACCOUNT, ...account })
  const view = renderApp('/account')
  await screen.findByRole('heading', { name: 'Seus dados' })
  return view
}

type User = Awaited<ReturnType<typeof openAccount>>['user']

/** At once: typed key by key in the whole app, it would take seconds. */
function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function changePassword(user: User, passwords: Partial<typeof PASSWORDS> = {}) {
  const typed = { ...PASSWORDS, ...passwords }
  fill('Senha atual', typed.currentPassword)
  fill('Nova senha', typed.password)
  fill('Repita a nova senha', typed.confirmation)
  await user.click(screen.getByRole('button', { name: 'Trocar senha' }))
}

const passwordFields = () => ['Senha atual', 'Nova senha', 'Repita a nova senha'].map((label) => screen.getByLabelText<HTMLInputElement>(label).value)
const region = (name: string) => within(screen.getByRole('region', { name }))

// SPEC-018 · See and update my account
describe('AccountPage', () => {
  beforeEach(() => {
    vi.spyOn(authApi, 'refresh').mockResolvedValue(SIGNED_IN)
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.spyOn(fiscalDataApi, 'get').mockResolvedValue({ taxRegime: null, cpf: null })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    session.clear()
  })

  it('SPEC-029 AC-8 · the way to the fiscal data opens the page at them', async () => {
    // Arrange
    vi.spyOn(myAccountApi, 'get').mockResolvedValue(ACCOUNT)

    // Act
    renderApp('/account#fiscal-data')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Dados fiscais' })).toHaveFocus()
  })

  it('AC-1 · shows what was registered, with the day in Brasília', async () => {
    // Act
    await openAccount({ accountName: 'Consultório Girassol' })

    // Assert
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Souza')
    expect(screen.getByLabelText('Nome da conta')).toHaveValue('Consultório Girassol')
    for (const text of ['06/012345', 'ana.souza@exemplo.com', '14/12/2026']) {
      expect(region('Seus dados').getByText(text)).toBeInTheDocument()
    }
  })

  it('AC-2 · the CRP and the e-mail are not fields, and the support corrects them', async () => {
    // Act
    await openAccount()

    // Assert
    expect(region('Seus dados').getAllByRole('textbox')).toHaveLength(2)
    const link = region('Seus dados').getByRole('link', { name: 'Suporte' })
    expect(link).toHaveAttribute('href', '/support')
    expect(link.closest('p')).toHaveTextContent('Para corrigir o CRP ou o e-mail, abra um chamado no Suporte.')
  })

  it('SPEC-023, AC-27 · each section says what it is about', async () => {
    // Act
    await openAccount()

    // Assert
    expect(region('Dados fiscais').getByText('Usados só para gerar os recibos do Receita Saúde.')).toBeInTheDocument()
    expect(region('Senha').getByText('Ao trocar a senha, você continua neste navegador e sai dos outros.')).toBeInTheDocument()
  })

  it('AC-3 · shows when and which version of the terms were accepted', async () => {
    // Act
    await openAccount()

    // Assert
    const terms = region('Termos aceitos')
    expect(terms.getByText(/Você aceitou/)).toHaveTextContent(
      'Você aceitou os Termos de Uso e a Política de Privacidade, versão 14/12/2026, em 14/12/2026 às 10:30.',
    )
    expect(terms.getByRole('link', { name: 'Termos de Uso' })).toHaveAttribute('href', '/terms')
    expect(terms.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute('href', '/privacy')
  })

  it('AC-4 · her name in the side menu opens the page', async () => {
    // Arrange
    wideScreen()
    vi.spyOn(myAccountApi, 'get').mockResolvedValue(ACCOUNT)
    const { user } = renderApp('/schedule')

    // Act
    await user.click(await screen.findByRole('link', { name: 'Ana Souza: minha conta' }))

    // Assert
    expect(await screen.findByRole('heading', { name: 'Minha conta' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/account')
  })

  it('SPEC-020 AC-11 · on a phone, "Mais" leads to the page', async () => {
    // Arrange
    vi.spyOn(myAccountApi, 'get').mockResolvedValue(ACCOUNT)
    const { user } = renderApp('/more')

    // Act
    await user.click(await screen.findByRole('link', { name: 'Minha conta' }))

    // Assert
    expect(await screen.findByRole('heading', { name: 'Minha conta' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/account')
  })

  it('AC-5 · saves the names and shows the new one in the menu', async () => {
    // Arrange
    wideScreen()
    const names = { name: 'Ana Souza Lima', accountName: 'Consultório Girassol' }
    const update = vi.spyOn(myAccountApi, 'update').mockResolvedValue({ ...ACCOUNT, ...names })
    const { user } = await openAccount()
    fill('Nome completo', names.name)
    fill('Nome da conta', names.accountName)

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar dados' }))

    // Assert
    expect(await findToast('Dados atualizados.')).toBeInTheDocument()
    expect(update).toHaveBeenCalledWith(names)
    expect(screen.getByRole('link', { name: 'Ana Souza Lima: minha conta' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome da conta')).toHaveValue(names.accountName)
  })

  it('AC-7 · shows the message under each name, keeps what was typed and sends nothing', async () => {
    // Arrange
    const update = vi.spyOn(myAccountApi, 'update')
    const { user } = await openAccount()
    fill('Nome completo', 'Al')
    fill('Nome da conta', 'Eu')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar dados' }))

    // Assert
    expect(screen.getByLabelText('Nome completo')).toHaveAccessibleDescription(SIGN_UP_MESSAGES.name)
    expect(screen.getByLabelText('Nome da conta')).toHaveAccessibleDescription(ACCOUNT_MESSAGES.accountName)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Al')
    expect(update).not.toHaveBeenCalled()
  })

  it('AC-9 · who is not the owner sees the name of the account as text', async () => {
    // Act
    await openAccount({ role: 'member', accountName: 'Clínica Girassol' })

    // Assert
    expect(screen.queryByLabelText('Nome da conta')).not.toBeInTheDocument()
    expect(region('Seus dados').getByText('Clínica Girassol')).toBeInTheDocument()
  })

  it('AC-10 · changes the password, stays on the page and empties the fields', async () => {
    // Arrange
    const change = vi.spyOn(myAccountApi, 'changePassword').mockResolvedValue({})
    const { user } = await openAccount()

    // Act
    await changePassword(user)

    // Assert
    expect(await findToast('Senha alterada.')).toBeInTheDocument()
    expect(change).toHaveBeenCalledWith(PASSWORDS)
    expect(passwordFields()).toEqual(['', '', ''])
    expect(screen.getByTestId('location')).toHaveTextContent('/account')
  })

  it.each([
    ['a weak password', { password: 'fraca', confirmation: 'fraca' }, 'Nova senha', SIGN_UP_MESSAGES.password],
    ['different passwords', { confirmation: 'Outra#Senha2026' }, 'Repita a nova senha', PASSWORD_RESET_MESSAGES.mismatch],
    ['the current password again', { currentPassword: PASSWORDS.password }, 'Nova senha', ACCOUNT_MESSAGES.samePassword],
  ])('AC-14 · shows the message of %s and sends nothing', async (_, passwords, label, message) => {
    // Arrange
    const change = vi.spyOn(myAccountApi, 'changePassword')
    const { user } = await openAccount()

    // Act
    await changePassword(user, passwords)

    // Assert
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message)
    expect(change).not.toHaveBeenCalled()
  })

  it('AC-13 · shows that the current password is wrong', async () => {
    // Arrange
    vi.spyOn(myAccountApi, 'changePassword').mockRejectedValue(refusedFields({ currentPassword: ACCOUNT_MESSAGES.wrongPassword }))
    const { user } = await openAccount()

    // Act
    await changePassword(user)

    // Assert
    expect(await screen.findByText('A senha atual está incorreta.')).toBeInTheDocument()
    expect(screen.getByLabelText('Senha atual')).toHaveAccessibleDescription('A senha atual está incorreta.')
  })

  it('AC-15 · shows that there were too many attempts', async () => {
    // Arrange
    const message = SESSION_MESSAGES.tooManySignIns
    vi.spyOn(myAccountApi, 'changePassword').mockRejectedValue(new ApiRequestError(429, message, { message }))
    const { user } = await openAccount()

    // Act
    await changePassword(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente novamente em 15 minutos.')
  })

  it('AC-16 · empties the fields when the screen refuses them, with the focus on the first refused', async () => {
    // Arrange
    const { user } = await openAccount()

    // Act
    await changePassword(user, { confirmation: 'Outra#Senha2026' })

    // Assert
    expect(passwordFields()).toEqual(['', '', ''])
    expect(screen.getByLabelText('Repita a nova senha')).toHaveFocus()
  })

  it('AC-16 · empties the fields when the API refuses them, with the focus on the first refused', async () => {
    // Arrange
    vi.spyOn(myAccountApi, 'changePassword').mockRejectedValue(refusedFields({ currentPassword: ACCOUNT_MESSAGES.wrongPassword }))
    const { user } = await openAccount()

    // Act
    await changePassword(user)

    // Assert
    await waitFor(() => expect(screen.getByLabelText('Senha atual')).toHaveFocus())
    expect(passwordFields()).toEqual(['', '', ''])
  })

  it('AC-16 · marks what the new password needs while she types', async () => {
    // Arrange
    const { user } = await openAccount()

    // Act
    await user.type(screen.getByLabelText('Nova senha'), 'No')

    // Assert
    const rules = within(screen.getByRole('list', { name: 'Requisitos da senha' })).getAllByRole('listitem')
    expect(rules.filter((rule) => rule.textContent?.includes('atendido')).map((rule) => rule.textContent)).toEqual([
      expect.stringContaining('Letra maiúscula'),
      expect.stringContaining('Letra minúscula'),
    ])
  })

  it.each(FAILURES)('AC-17 · %s while loading shows the message', async (_, failure) => {
    // Arrange
    vi.spyOn(myAccountApi, 'get').mockRejectedValue(failure)

    // Act
    renderApp('/account')

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
  })

  it('AC-17 · "Tentar novamente" loads the page after a failure', async () => {
    // Arrange
    const get = vi.spyOn(myAccountApi, 'get').mockRejectedValue(OFFLINE)
    const { user } = renderApp('/account')
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
    get.mockResolvedValue(ACCOUNT)

    // Act
    await user.click(retry)

    // Assert
    expect(await screen.findByRole('heading', { name: 'Seus dados' })).toBeInTheDocument()
  })

  it.each(FAILURES)('AC-17 · %s while saving the names keeps what was typed', async (_, failure) => {
    // Arrange
    vi.spyOn(myAccountApi, 'update').mockRejectedValue(failure)
    const { user } = await openAccount()
    fill('Nome completo', 'Ana Souza Lima')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar dados' }))

    // Assert
    expect(await region('Seus dados').findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Souza Lima')
  })

  it('AC-17 · a failure to change the password shows next to that form', async () => {
    // Arrange
    vi.spyOn(myAccountApi, 'changePassword').mockRejectedValue(OFFLINE)
    const { user } = await openAccount()

    // Act
    await changePassword(user)

    // Assert
    expect(await region('Senha').findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
  })

  it('AC-18 · leads a platform admin to the accounts, without a way to this page', async () => {
    // Arrange
    wideScreen()
    vi.spyOn(authApi, 'refresh').mockResolvedValue({ ...SIGNED_IN, user: { ...SIGNED_IN.user, platformAdmin: true, account: null } })
    vi.spyOn(platformAccountsApi, 'list').mockResolvedValue({ accounts: [], total: 0, page: 1, size: 10 })

    // Act
    renderApp('/account')

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/admin/accounts'))
    expect(screen.queryByRole('link', { name: /minha conta/i })).not.toBeInTheDocument()
  })

  it('AC-21 · asks before leaving with a name typed and not saved', async () => {
    // Arrange
    wideScreen()
    const list = vi.spyOn(supportTicketsApi, 'list').mockResolvedValue({ tickets: [], total: 0, page: 1, size: 10 })
    const { user } = await openAccount()
    fill('Nome completo', 'Ana Souza Lima')

    // Act
    await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Suporte' }))

    // Assert
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(ACCOUNT_MESSAGES.leave)
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Souza Lima')
    expect(list).not.toHaveBeenCalled()
  })
  it('AC-21 · her name in the menu, already on the page, neither asks nor loses what was typed', async () => {
    // Arrange
    wideScreen()
    const { user } = await openAccount()
    fill('Nome completo', 'Ana Souza Lima')

    // Act
    await user.click(screen.getByRole('link', { name: 'Ana Souza: minha conta' }))

    // Assert
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Souza Lima')
  })

  it('AC-9 · a refusal reads the account again, renamed by its owner meanwhile', async () => {
    // Arrange
    const message = SESSION_MESSAGES.noAccess
    vi.spyOn(myAccountApi, 'update').mockRejectedValue(new ApiRequestError(403, message, { message }))
    const { user } = await openAccount({ role: 'member', accountName: 'Clínica Girassol' })
    vi.mocked(myAccountApi.get).mockResolvedValue({ ...ACCOUNT, role: 'member', accountName: 'Clínica Açucena' })
    fill('Nome completo', 'Ana Souza Lima')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar dados' }))

    // Assert
    expect(await screen.findByText('Clínica Açucena')).toBeInTheDocument()
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Souza Lima')
  })

  describe('SPEC-032 · how the account uses Favo', () => {
    const PATIENTS = 'Atendo pacientes'
    const ROOMS = 'Alugo salas para outros profissionais'
    const BOTH = { seesPatients: true, subletsRooms: true }
    const ONLY_ROOMS = { features: { seesPatients: false, subletsRooms: true }, crp: null, document: '12ABC34501DE35' }
    const form = () => region('Como você usa o Favo')
    const save = (user: User) => user.click(form().getByRole('button', { name: 'Salvar' }))

    it('AC-12 · shows what the account has on', async () => {
      // Act
      await openAccount()

      // Assert
      expect(form().getByRole('checkbox', { name: PATIENTS })).toBeChecked()
      expect(form().getByRole('checkbox', { name: ROOMS })).not.toBeChecked()
      expect(form().getByText('Define o que aparece no menu.')).toBeInTheDocument()
      expect(form().getByText('Desligar esconde do menu, mas não apaga nada.')).toBeInTheDocument()
    })

    it('AC-13 · turning one on saves both and says it', async () => {
      // Arrange
      const setFeatures = vi.spyOn(myAccountApi, 'setFeatures').mockResolvedValue({ ...ACCOUNT, features: BOTH })
      const { user } = await openAccount()
      await user.click(form().getByRole('checkbox', { name: ROOMS }))

      // Act
      await save(user)

      // Assert
      expect(await screen.findByText(ACCOUNT_MESSAGES.updated)).toBeInTheDocument()
      expect(setFeatures).toHaveBeenCalledWith({ ...BOTH, crp: null })
    })

    it('AC-14 · turning the patients off changes the menu at once', async () => {
      // Arrange
      vi.spyOn(myAccountApi, 'setFeatures').mockResolvedValue({ ...ACCOUNT, features: ONLY_ROOMS.features })
      const { user } = await openAccount({ features: BOTH })
      await user.click(form().getByRole('checkbox', { name: PATIENTS }))

      // Act
      await save(user)

      // Assert
      await screen.findByText(ACCOUNT_MESSAGES.updated)
      const menu = within(screen.getByRole('navigation', { name: 'Menu' }))
      expect(menu.queryByRole('link', { name: 'Pacientes' })).not.toBeInTheDocument()
      expect(menu.getByRole('link', { name: 'Início' })).toBeInTheDocument()
    })

    it('AC-14 · nothing of a patient stays in the menu of the computer', async () => {
      // Arrange
      wideScreen()
      vi.useFakeTimers({ toFake: ['Date'], now: NOW })
      vi.spyOn(homeApi, 'get').mockResolvedValue(BUSY)
      vi.spyOn(myAccountApi, 'setFeatures').mockResolvedValue({ ...ACCOUNT, features: ONLY_ROOMS.features })
      const { user } = await openAccount({ features: BOTH })
      await screen.findByText('Lívia Barreto')
      await user.click(form().getByRole('checkbox', { name: PATIENTS }))

      // Act
      await save(user)

      // Assert
      await screen.findByText(ACCOUNT_MESSAGES.updated)
      expect(screen.queryByText('Lívia Barreto')).not.toBeInTheDocument()
      expect(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('link', { name: 'Início' })).toBeInTheDocument()
      vi.useRealTimers()
    })

    it('AC-14 · asks before losing the fiscal data typed and not saved', async () => {
      // Arrange
      const setFeatures = vi.spyOn(myAccountApi, 'setFeatures')
      const { user } = await openAccount({ features: BOTH })
      await screen.findByLabelText('Seu CPF')
      fill('Seu CPF', '529.982.247-25')
      await user.click(form().getByRole('checkbox', { name: PATIENTS }))

      // Act
      await save(user)

      // Assert
      expect(screen.getByRole('alertdialog', { name: 'Salvar sem os dados fiscais?' })).toBeInTheDocument()
      expect(setFeatures).not.toHaveBeenCalled()
    })

    it('AC-15 · with none on, asks for one and sends nothing', async () => {
      // Arrange
      const setFeatures = vi.spyOn(myAccountApi, 'setFeatures')
      const { user } = await openAccount()
      await user.click(form().getByRole('checkbox', { name: PATIENTS }))

      // Act
      await save(user)

      // Assert
      expect(form().getByRole('checkbox', { name: PATIENTS })).toHaveAccessibleDescription(ACCOUNT_FEATURES_MESSAGES.none)
      await waitFor(() => expect(form().getByRole('checkbox', { name: PATIENTS })).toHaveFocus())
      expect(setFeatures).not.toHaveBeenCalled()
    })

    it('AC-16 · without a CRP, seeing patients asks for it', async () => {
      // Arrange
      const setFeatures = vi.spyOn(myAccountApi, 'setFeatures')
      const { user } = await openAccount(ONLY_ROOMS)
      await user.click(form().getByRole('checkbox', { name: PATIENTS }))

      // Act
      await save(user)

      // Assert
      expect(form().getByLabelText('CRP')).toHaveAccessibleDescription(expect.stringContaining(SIGN_UP_MESSAGES.crp))
      await waitFor(() => expect(form().getByLabelText('CRP')).toHaveFocus())
      expect(setFeatures).not.toHaveBeenCalled()
    })

    it('AC-16 · a valid CRP is sent, and the menu gets the patients', async () => {
      // Arrange
      vi.mocked(authApi.refresh).mockResolvedValue({ ...SIGNED_IN, user: { ...SIGNED_IN.user, account: { id: 'a1', name: 'Espaço Ipê', features: ONLY_ROOMS.features } } })
      const setFeatures = vi.spyOn(myAccountApi, 'setFeatures').mockResolvedValue({ ...ACCOUNT, features: BOTH })
      const { user } = await openAccount(ONLY_ROOMS)
      await user.click(form().getByRole('checkbox', { name: PATIENTS }))
      fill('CRP', '06/012345')

      // Act
      await save(user)

      // Assert
      expect(await screen.findByRole('link', { name: 'Pacientes' })).toBeInTheDocument()
      expect(setFeatures).toHaveBeenCalledWith({ ...BOTH, crp: '06/012345' })
      await waitFor(() => expect(form().queryByLabelText('CRP')).not.toBeInTheDocument())
    })

    it('AC-16 · a CRP of someone else is told under it', async () => {
      // Arrange
      vi.spyOn(myAccountApi, 'setFeatures').mockRejectedValue(new ApiRequestError(409, SIGN_UP_MESSAGES.crpTaken, { message: SIGN_UP_MESSAGES.crpTaken, fields: { crp: SIGN_UP_MESSAGES.crpTaken } }))
      const { user } = await openAccount(ONLY_ROOMS)
      await user.click(form().getByRole('checkbox', { name: PATIENTS }))
      fill('CRP', '06/123456')

      // Act
      await save(user)

      // Assert
      expect(await form().findByText(SIGN_UP_MESSAGES.crpTaken)).toBeInTheDocument()
      expect(form().getByLabelText('CRP')).toHaveValue('06/123456')
    })

    it('AC-18 · without a CRP, shows the CNPJ with its symbols and how to correct it', async () => {
      // Act
      await openAccount(ONLY_ROOMS)

      // Assert
      expect(region('Seus dados').getByText('12.ABC.345/01DE-35')).toBeInTheDocument()
      expect(region('Seus dados').queryByText('CRP')).not.toBeInTheDocument()
      expect(region('Seus dados').getByRole('link', { name: 'Suporte' }).closest('p')).toHaveTextContent('Para corrigir o CPF, o CNPJ ou o e-mail, abra um chamado no Suporte.')
      expect(screen.queryByRole('region', { name: 'Dados fiscais' })).not.toBeInTheDocument()
    })

    it('AC-19 · a member who is not the owner does not see it', async () => {
      // Act
      await openAccount({ role: 'member' })

      // Assert
      expect(screen.queryByRole('region', { name: 'Como você usa o Favo' })).not.toBeInTheDocument()
    })

    it.each(FAILURES)('AC-26 · %s keeps what was marked', async (_, failure) => {
      // Arrange
      vi.spyOn(myAccountApi, 'setFeatures').mockRejectedValue(failure)
      const { user } = await openAccount()
      await user.click(form().getByRole('checkbox', { name: ROOMS }))

      // Act
      await save(user)

      // Assert
      expect(await form().findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(form().getByRole('checkbox', { name: ROOMS })).toBeChecked()
    })
  })
})
