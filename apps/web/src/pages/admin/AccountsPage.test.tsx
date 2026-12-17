import { AUTH_MESSAGES } from '@favo/shared'
import type { AccountSummary } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { platformAccountsApi } from '@/lib/api'
import { FAILURES, OFFLINE } from '@/pages/schedule/test-support'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { AdminRoutes } from './AdminRoutes'
import { account, accountList } from './fixtures'

const ANA = account('c1')
const BIA = account('c2', { name: 'Bia Lima', email: 'bia.lima@exemplo.com', active: false })

const open = (path = '/admin/accounts') => renderAt(path, '*', <AdminRoutes />)
const row = (name: string) => screen.getAllByRole('listitem').find((item) => within(item).queryByText(name))!

// SPEC-014 · Sign in as the platform admin and manage the accounts
describe('AccountsPage', () => {
  beforeEach(() => {
    let accounts = [BIA, ANA]
    vi.spyOn(platformAccountsApi, 'list').mockImplementation(async () => accountList(accounts))
    vi.spyOn(platformAccountsApi, 'setActive').mockImplementation(async (id, active) => {
      accounts = accounts.map((item) => (item.id === id ? { ...item, active } : item))
      return accounts.find((item) => item.id === id)!
    })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.restoreAllMocks()
  })

  async function askToDeactivate() {
    const view = open()
    await view.user.click(await screen.findByRole('button', { name: 'Desativar Ana Souza' }))
    return { ...view, dialog: screen.getByRole('alertdialog', { name: 'Desativar a conta de Ana Souza?' }) }
  }

  it('AC-5 · lists each account with name, e-mail, creation date in Brasília and state', async () => {
    // Act
    open()

    // Assert
    await screen.findByText('Ana Souza')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Bia LimaDesativadabia.lima@exemplo.comCriada em 16/12/2026Reativar',
      'Ana SouzaAtivaana.souza@exemplo.comCriada em 16/12/2026Desativar',
    ])
  })

  it('AC-6 · "Próxima" opens the next 20', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockImplementation(async ({ page }) => accountList([ANA], { total: 21, page }))
    const { user } = open()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Próxima' }))

    // Assert
    expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/admin/accounts?page=2')
    expect(platformAccountsApi.list).toHaveBeenLastCalledWith({ page: 2, size: 20 })
  })

  it('AC-6 · another page does not keep the message about an account of this one', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockImplementation(async ({ page }) => accountList([BIA], { total: 21, page }))
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Reativar Bia Lima' }))
    await findToast('Conta reativada.')

    // Act
    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    // Assert
    expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Conta reativada.')).not.toBeInTheDocument())
  })

  it('AC-6 · a page past the end shows the last one', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockImplementation(async ({ page }) => accountList(page <= 2 ? [ANA] : [], { total: 21, page }))

    // Act
    open('/admin/accounts?page=9')

    // Assert
    expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
  })

  it('AC-6 · without accounts, says so', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockResolvedValue(accountList())

    // Act
    open()

    // Assert
    expect(await screen.findByText('Nenhuma conta ainda.')).toBeInTheDocument()
  })

  it('AC-7 · asks before deactivating, saying what happens', async () => {
    // Act
    const { dialog } = await askToDeactivate()

    // Assert
    expect(dialog).toHaveAccessibleDescription('Quem usa esta conta não conseguirá mais entrar. Nada do que foi registrado é apagado.')
    expect(platformAccountsApi.setActive).not.toHaveBeenCalled()
  })

  it('AC-7 · "Cancelar" leaves the account active', async () => {
    // Arrange
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))

    // Assert
    expect(platformAccountsApi.setActive).not.toHaveBeenCalled()
    expect(within(row('Ana Souza')).getByText('Ativa')).toBeInTheDocument()
  })

  it('AC-7 · "Desativar" deactivates the account', async () => {
    // Arrange
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Desativar' }))

    // Assert
    expect(await findToast('Conta desativada.')).toBeInTheDocument()
    expect(within(row('Ana Souza')).getByText('Desativada')).toBeInTheDocument()
    expect(platformAccountsApi.setActive).toHaveBeenCalledExactlyOnceWith('c1', false)
  })

  it('AC-7 · after deactivating, the focus goes to the title instead of being lost with the button', async () => {
    // Arrange
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Desativar' }))

    // Assert
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Contas' })).toHaveFocus())
  })

  it('#89 · a new action takes away the toast of the one before, which could be read as its result', async () => {
    // Arrange
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Reativar Bia Lima' }))
    await findToast('Conta reativada.')
    vi.mocked(platformAccountsApi.setActive).mockRejectedValue(new Error('offline'))
    await user.click(screen.getByRole('button', { name: 'Desativar Ana Souza' }))

    // Act
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Desativar' }))

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    await waitFor(() => expect(screen.queryByText('Conta reativada.')).not.toBeInTheDocument())
  })

  it('AC-9 · "Reativar" reactivates the account', async () => {
    // Arrange
    const { user } = open()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Reativar Bia Lima' }))

    // Assert
    expect(await findToast('Conta reativada.')).toBeInTheDocument()
    expect(within(row('Bia Lima')).getByText('Ativa')).toBeInTheDocument()
    expect(platformAccountsApi.setActive).toHaveBeenCalledExactlyOnceWith('c2', true)
  })

  it.each(FAILURES)('AC-16 · after %s, the list that did not load can be tried again', async (_, failure) => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockRejectedValueOnce(failure)
    const { user } = open()
    await screen.findByText('Algo deu errado. Tente novamente em instantes.')

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    // Assert
    expect(await screen.findByText('Ana Souza')).toBeInTheDocument()
  })

  it.each(FAILURES)('AC-16 · %s while deactivating leaves the account active', async (_, failure) => {
    // Arrange
    vi.mocked(platformAccountsApi.setActive).mockRejectedValue(failure)
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Desativar' }))

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(within(row('Ana Souza')).getByText('Ativa')).toBeInTheDocument()
  })

  it('AC-9 · a change answered while the next page loads does not stop it', async () => {
    // Arrange
    let finishChange: (changed: AccountSummary) => void = () => {}
    vi.mocked(platformAccountsApi.setActive).mockReturnValue(new Promise((resolve) => (finishChange = resolve)))
    const second = accountList([ANA], { total: 21, page: 2 })
    vi.mocked(platformAccountsApi.list).mockImplementation(({ page }) =>
      page === 1
        ? Promise.resolve(accountList([BIA], { total: 21 }))
        : new Promise((resolve) => setTimeout(() => resolve(second), 100)),
    )
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Reativar Bia Lima' }))
    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    // Act
    await act(async () => finishChange({ ...BIA, active: true }))

    // Assert
    expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
  })

  it('AC-16 · without a connection, reactivating fails at once', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.setActive).mockRejectedValue(OFFLINE)
    const { user } = open()
    const reactivate = await screen.findByRole('button', { name: 'Reativar Bia Lima' })
    onlineManager.setOnline(false)

    // Act
    await user.click(reactivate)

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reativar Bia Lima' })).toBeEnabled())
  })
})
