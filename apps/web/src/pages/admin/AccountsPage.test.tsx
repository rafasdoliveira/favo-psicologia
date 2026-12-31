import { AUTH_MESSAGES, PLATFORM_ADMIN_MESSAGES } from '@favo/shared'
import type { AccountSummary } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { platformAccountsApi } from '@/lib/api'
import { FAILURES, OFFLINE } from '@/pages/schedule/test-support'
import { renderAt } from '@/test/render'
import { wideScreen } from '@/test/wide-screen'
import { findToast } from '@/test/toast'
import { AdminRoutes } from './AdminRoutes'
import { account, accountList } from './fixtures'
import { choose } from '@/test/choose'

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
    // SPEC-017 (AC-12) added the counts and the last access to each account
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Bia Limabia.lima@exemplo.comCriada em: 16/12/2026DesativadaPacientes: 12Atend. no mês: 30Último acesso: 31/12/2026Reativar',
      'Ana Souzaana.souza@exemplo.comCriada em: 16/12/2026AtivaPacientes: 12Atend. no mês: 30Último acesso: 31/12/2026Desativar',
    ])
  })

  it('AC-6 · "Próxima" opens the next 10', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockImplementation(async ({ page }) => accountList([ANA], { total: 11, page }))
    const { user } = open()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Próxima página' }))

    // Assert
    expect(await screen.findByText('2 de 2')).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/admin/accounts?page=2')
    // SPEC-017 (AC-8): the filters go with the page
    expect(platformAccountsApi.list).toHaveBeenLastCalledWith({ search: '', page: 2, size: 10 })
  })

  it('AC-6 · another page does not keep the message about an account of this one', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockImplementation(async ({ page }) => accountList([BIA], { total: 11, page }))
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Reativar Bia Lima' }))
    await findToast('Conta reativada.')

    // Act
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))

    // Assert
    expect(await screen.findByText('2 de 2')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Conta reativada.')).not.toBeInTheDocument())
  })

  it('#124 · a page that fails to load keeps the focus in the list, beside "Tentar novamente"', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockImplementation(async ({ page }) => {
      if (page === 2) throw new Error('offline')
      return accountList([ANA], { total: 11, page })
    })
    const { user } = open()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Próxima página' }))

    // Assert
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
    const list = screen.getByRole('region', { name: 'Itens da lista' })
    expect(list).toHaveFocus()
    expect(list).toContainElement(retry)
  })

  it('AC-6 · a page past the end shows the last one', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockImplementation(async ({ page }) => accountList(page <= 2 ? [ANA] : [], { total: 11, page }))

    // Act
    open('/admin/accounts?page=9')

    // Assert
    expect(await screen.findByText('2 de 2')).toBeInTheDocument()
  })

  it('AC-6 · without accounts, says so', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.list).mockResolvedValue(accountList())

    // Act
    open()

    // Assert
    expect(await screen.findByText('Nenhuma conta ainda.')).toBeInTheDocument()
  })

  it('AC-7, SPEC-022 AC-27 · asks before deactivating, saying what happens', async () => {
    // Act
    const { dialog } = await askToDeactivate()

    // Assert
    expect(dialog).toHaveAccessibleDescription('Quem usa esta conta não conseguirá mais entrar. Nada do que foi registrado é apagado.')
    expect(within(dialog).getAllByRole('button').map((button) => button.textContent)).toEqual(['Desativar conta', 'Voltar'])
    expect(platformAccountsApi.setActive).not.toHaveBeenCalled()
  })

  it('AC-7 · "Voltar" leaves the account active', async () => {
    // Arrange
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Voltar' }))

    // Assert
    expect(platformAccountsApi.setActive).not.toHaveBeenCalled()
    expect(within(row('Ana Souza')).getByText('Ativa')).toBeInTheDocument()
  })

  it('AC-7 · "Desativar" deactivates the account', async () => {
    // Arrange
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Desativar conta' }))

    // Assert
    expect(await findToast('Conta desativada.')).toBeInTheDocument()
    expect(within(row('Ana Souza')).getByText('Desativada')).toBeInTheDocument()
    expect(platformAccountsApi.setActive).toHaveBeenCalledExactlyOnceWith('c1', false)
  })

  it('AC-7 · after deactivating, the focus goes to the title instead of being lost with the button', async () => {
    // Arrange
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Desativar conta' }))

    // Assert
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Contas' })).toHaveFocus())
  })

  it('#128 · after a failure to deactivate, the focus goes to the title instead of back to the button', async () => {
    // Arrange
    vi.mocked(platformAccountsApi.setActive).mockRejectedValue(new Error('offline'))
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Desativar conta' }))

    // Assert
    await screen.findByRole('alert')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Contas' })).toHaveFocus())
  })

  it('#128 · giving up deactivating gives the focus back to the button "Desativar"', async () => {
    // Arrange
    const { user, dialog } = await askToDeactivate()

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Voltar' }))

    // Assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Desativar Ana Souza' })).toHaveFocus())
  })

  it('#89 · a new action takes away the toast of the one before, which could be read as its result', async () => {
    // Arrange
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Reativar Bia Lima' }))
    await findToast('Conta reativada.')
    vi.mocked(platformAccountsApi.setActive).mockRejectedValue(new Error('offline'))
    await user.click(screen.getByRole('button', { name: 'Desativar Ana Souza' }))

    // Act
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Desativar conta' }))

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
    await user.click(within(dialog).getByRole('button', { name: 'Desativar conta' }))

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(within(row('Ana Souza')).getByText('Ativa')).toBeInTheDocument()
  })

  it('AC-9 · a change answered while the next page loads does not stop it', async () => {
    // Arrange
    let finishChange: (changed: AccountSummary) => void = () => {}
    vi.mocked(platformAccountsApi.setActive).mockReturnValue(new Promise((resolve) => (finishChange = resolve)))
    const second = accountList([ANA], { total: 11, page: 2 })
    vi.mocked(platformAccountsApi.list).mockImplementation(({ page }) =>
      page === 1
        ? Promise.resolve(accountList([BIA], { total: 11 }))
        : new Promise((resolve) => setTimeout(() => resolve(second), 100)),
    )
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Reativar Bia Lima' }))
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))

    // Act
    await act(async () => finishChange({ ...BIA, active: true }))

    // Assert
    expect(await screen.findByText('2 de 2')).toBeInTheDocument()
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

  // SPEC-017 · Find the accounts and follow their use as the platform admin
  describe('finding and following the accounts', () => {
    const called = () => vi.mocked(platformAccountsApi.list).mock.lastCall?.[0]
    /** The name, which heads the row, and then the other cells. */
    const cellsOf = (line: HTMLElement) =>
      [...within(line).getAllByRole('rowheader'), ...within(line).getAllByRole('cell')].map((cell) => cell.textContent)

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    /** The values of the first account under each column whose title is given. */
    async function firstRow(...titles: string[]) {
      const table = await screen.findByRole('table', { name: 'Contas' })
      const columns = within(table).getAllByRole('columnheader').map((cell) => cell.textContent)
      const cells = cellsOf(within(table).getAllByRole('row')[1])
      return titles.map((title) => cells[columns.indexOf(title)])
    }

    it('AC-1, SPEC-022 AC-26 · from 1024 px, the accounts are in a table with the columns of the spec', async () => {
      // Arrange
      wideScreen()

      // Act
      open()

      // Assert
      const table = await screen.findByRole('table', { name: 'Contas' })
      const columns = within(table).getAllByRole('columnheader').map((cell) => cell.textContent)
      expect(columns.filter((title) => ['Conta', 'E-mail', 'Criada em', 'Situação', 'Último acesso', 'Ação'].includes(title!))).toEqual([
        'Conta',
        'Criada em',
        'Situação',
        'Último acesso',
        'Ação',
      ])
      expect(await firstRow('Conta', 'Criada em', 'Situação', 'Ação')).toEqual([
        'Bia Limabia.lima@exemplo.com',
        '16/12/2026',
        'Desativada',
        'Reativar',
      ])
    })

    it('AC-2 · the counts come right after "Situação"', async () => {
      // Arrange
      wideScreen()

      // Act
      open()

      // Assert
      const table = await screen.findByRole('table', { name: 'Contas' })
      const columns = within(table).getAllByRole('columnheader').map((cell) => cell.textContent)
      expect(columns.slice(columns.indexOf('Situação') + 1, columns.indexOf('Situação') + 3)).toEqual(['Pacientes', 'Atend. no mês'])
      expect(await firstRow('Pacientes', 'Atend. no mês')).toEqual(['12', '30'])
    })

    it('AC-3 · a last access at 23:30 of 31/12 in Brasília shows 31/12, though already 2027 in UTC', async () => {
      // Arrange
      wideScreen()

      // Act
      open()

      // Assert
      expect(await firstRow('Último acesso')).toEqual(['31/12/2026'])
    })

    it('AC-3 · an account never used says "Nunca" in the last access', async () => {
      // Arrange
      wideScreen()
      vi.mocked(platformAccountsApi.list).mockResolvedValue(accountList([account('c3', { lastAccessAt: null })]))

      // Act
      open()

      // Assert
      expect(await firstRow('Último acesso')).toEqual(['Nunca'])
    })

    it('#152 · after a search, tells a screen reader that nothing was found', async () => {
      // Arrange
      vi.mocked(platformAccountsApi.list).mockImplementation(async (query) => accountList(query.search ? [] : [account('a1')]))
      const { user } = open()
      await screen.findByText('1 item')

      // Act
      await user.type(screen.getByLabelText('Buscar por nome ou e-mail'), 'lima')

      // Assert
      expect((await screen.findByText(PLATFORM_ADMIN_MESSAGES.noMatch)).parentElement).toHaveAttribute('aria-live', 'polite')
    })

    it('AC-5 · what is typed in the search goes to the API and to the address', async () => {
      // Arrange
      const { user } = open()
      await screen.findByText('Ana Souza')

      // Act
      await user.type(screen.getByLabelText('Buscar por nome ou e-mail'), 'lima')

      // Assert
      await waitFor(() => expect(called()).toEqual({ search: 'lima', page: 1, size: 10 }))
      expect(screen.getByTestId('path')).toHaveTextContent('/admin/accounts?search=lima')
    })

    it('AC-6 · "Desativadas" asks only for the deactivated accounts', async () => {
      // Arrange
      const { user } = open()
      await screen.findByText('Ana Souza')

      // Act
      await choose(user, 'Situação', 'Desativadas')

      // Assert
      await waitFor(() => expect(called()).toEqual({ search: '', status: 'deactivated', page: 1, size: 10 }))
      expect(screen.getByTestId('path')).toHaveTextContent('/admin/accounts?status=deactivated')
    })

    it('AC-7 · the creation period goes to the API, either side of it alone', async () => {
      // Arrange
      open()
      await screen.findByText('Ana Souza')

      // Act
      fireEvent.change(screen.getByLabelText('Criada de'), { target: { value: '01/03/2026' } })

      // Assert
      await waitFor(() => expect(called()).toEqual({ search: '', from: '2026-03-01', page: 1, size: 10 }))
      expect(screen.getByTestId('path')).toHaveTextContent('/admin/accounts?from=2026-03-01')
    })

    it('AC-8 · an address with filters shows them chosen and asks with all of them', async () => {
      // Act
      open('/admin/accounts?search=lima&status=active&from=2026-03-01&to=2026-03-31&page=2')

      // Assert
      await waitFor(() => expect(called()).toEqual({ search: 'lima', status: 'active', from: '2026-03-01', to: '2026-03-31', page: 2, size: 10 }))
      expect(screen.getByLabelText('Buscar por nome ou e-mail')).toHaveValue('lima')
      expect(screen.getByLabelText('Situação')).toHaveTextContent('Ativas')
      expect(screen.getByLabelText('Criada de')).toHaveValue('01/03/2026')
      expect(screen.getByLabelText('até')).toHaveValue('31/03/2026')
    })

    it('AC-9 · filters that match no account say so, and "Limpar filtros" shows every account again', async () => {
      // Arrange
      vi.mocked(platformAccountsApi.list).mockImplementation(async (query) => accountList(query.status ? [] : [ANA]))
      const { user } = open('/admin/accounts?status=deactivated&from=2026-03-01')
      expect(await screen.findByText('Nenhuma conta encontrada com esses filtros.')).toBeInTheDocument()

      // Act
      await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))

      // Assert
      expect(await screen.findByText('Ana Souza')).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/accounts$/)
      expect(screen.getByLabelText('Situação')).toHaveTextContent('Todas')
      expect(screen.getByLabelText('Criada de')).toHaveValue('')
    })

    it('AC-9 · after "Limpar filtros", the focus is in the search', async () => {
      // Arrange
      vi.mocked(platformAccountsApi.list).mockImplementation(async (query) => accountList(query.status ? [] : [ANA]))
      const { user } = open('/admin/accounts?status=deactivated')

      // Act
      await user.click(await screen.findByRole('button', { name: 'Limpar filtros' }))

      // Assert
      await screen.findByText('Ana Souza')
      expect(screen.getByLabelText('Buscar por nome ou e-mail')).toHaveFocus()
    })

    it('AC-8 · the foot of the list says how many accounts match the filters', async () => {
      // Arrange
      vi.mocked(platformAccountsApi.list).mockResolvedValue(accountList([ANA], { total: 11 }))

      // Act
      open('/admin/accounts?search=souza')

      // Assert
      expect(await screen.findByText('11 contas')).toBeInTheDocument()
    })

    it('AC-1 · an account without an owner says so in place of the e-mail', async () => {
      // Arrange
      wideScreen()
      vi.mocked(platformAccountsApi.list).mockResolvedValue(accountList([account('c4', { email: null })]))

      // Act
      open()

      // Assert
      const table = await screen.findByRole('table', { name: 'Contas' })
      expect(table).toBeInTheDocument()
      expect(await firstRow('Conta')).toEqual([expect.stringMatching(/Sem e-mail$/)])
    })

    it('AC-10 · a change of filter goes back to the first page', async () => {
      // Arrange
      vi.mocked(platformAccountsApi.list).mockImplementation(async ({ page }) => accountList([ANA], { total: 21, page }))
      const { user } = open('/admin/accounts?page=2')
      await screen.findByText('2 de 3')

      // Act
      await choose(user, 'Situação', 'Ativas')

      // Assert
      expect(await screen.findByText('1 de 3')).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent('/admin/accounts?status=active')
    })

    it('AC-11 · a start after the end is refused next to the dates, keeping the accounts', async () => {
      // Arrange
      open('/admin/accounts?to=2026-03-31')
      await screen.findByText('Ana Souza')

      // Act
      fireEvent.change(screen.getByLabelText('Criada de'), { target: { value: '01/04/2026' } })

      // Assert
      expect(await screen.findByText('A data inicial deve ser antes da final.')).toBeInTheDocument()
      expect(screen.getByLabelText('até')).toHaveAccessibleDescription('A data inicial deve ser antes da final.')
      expect(screen.getByText('Ana Souza')).toBeInTheDocument()
      expect(called()).toEqual({ search: '', to: '2026-03-31', page: 1, size: 10 })
    })

    it.each(['01/03', '31/02/2026'])('AC-11 · %s left in the field is refused next to the dates, keeping the accounts', async (typed) => {
      // Arrange
      const { user } = open()
      await screen.findByText('Ana Souza')
      await user.type(screen.getByLabelText('Criada de'), typed)

      // Act
      await user.tab()

      // Assert
      expect(await screen.findByText('Informe uma data válida.')).toBeInTheDocument()
      expect(screen.getByLabelText('Criada de')).toHaveValue(typed)
      expect(screen.getByText('Ana Souza')).toBeInTheDocument()
      expect(called()).toEqual({ search: '', page: 1, size: 10 })
    })

    it('AC-7 · a date without the zeros is completed when the field is left, and applied', async () => {
      // Arrange
      const { user } = open()
      await screen.findByText('Ana Souza')
      await user.click(screen.getByLabelText('Criada de'))
      await user.paste('1/3/2026')

      // Act
      await user.tab()

      // Assert
      await waitFor(() => expect(called()).toEqual({ search: '', from: '2026-03-01', page: 1, size: 10 }))
      expect(screen.getByLabelText('Criada de')).toHaveValue('01/03/2026')
      expect(screen.queryByText('Informe uma data válida.')).not.toBeInTheDocument()
    })

    it('AC-11 · a search does not erase a date typed by halves, nor its error', async () => {
      // Arrange
      const { user } = open()
      await screen.findByText('Ana Souza')
      await user.type(screen.getByLabelText('Criada de'), '01/03')

      // Act
      await user.type(screen.getByLabelText('Buscar por nome ou e-mail'), 'lima')

      // Assert
      await waitFor(() => expect(called()).toEqual({ search: 'lima', page: 1, size: 10 }))
      expect(screen.getByLabelText('Criada de')).toHaveValue('01/03')
      expect(screen.getByText('Informe uma data válida.')).toBeInTheDocument()
    })

    it('AC-9 · "Limpar filtros" also takes a date typed by halves', async () => {
      // Arrange
      vi.mocked(platformAccountsApi.list).mockImplementation(async (query) => accountList(query.status ? [] : [ANA]))
      const { user } = open('/admin/accounts?status=deactivated')
      const clear = await screen.findByRole('button', { name: 'Limpar filtros' })
      await user.type(screen.getByLabelText('Criada de'), '01/03')

      // Act
      await user.click(clear)

      // Assert
      await screen.findByText('Ana Souza')
      expect(screen.getByLabelText('Criada de')).toHaveValue('')
      expect(screen.queryByText('Informe uma data válida.')).not.toBeInTheDocument()
    })

    it('AC-11 · a year still being typed keeps the accounts, without asking with it', async () => {
      // Arrange
      open()
      await screen.findByText('Ana Souza')

      // Act
      fireEvent.change(screen.getByLabelText('Criada de'), { target: { value: '01/03/0202' } })

      // Assert
      await new Promise((resolve) => setTimeout(resolve, 400))
      expect(screen.getByText('Ana Souza')).toBeInTheDocument()
      expect(called()).toEqual({ search: '', page: 1, size: 10 })
    })

    it('AC-11 · an address with a filter that is not valid shows its message, without asking the API', async () => {
      // Act
      open('/admin/accounts?status=all')

      // Assert
      expect(await screen.findByText('Escolha uma situação válida.')).toBeInTheDocument()
      expect(platformAccountsApi.list).not.toHaveBeenCalled()
    })

    it('AC-12 · below 1024 px, each account is a row with the data in the order of the columns', async () => {
      // Act
      open()

      // Assert
      await screen.findByText('Ana Souza')
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      expect(row('Ana Souza')).toHaveTextContent(/Criada em: .*Ativa.*Pacientes: .*Atend\. no mês: .*Último acesso: /)
    })

    it('AC-13 · a deactivated account stays in place under "Ativas", with its counts', async () => {
      // Arrange
      wideScreen()
      vi.mocked(platformAccountsApi.list).mockImplementation(async (query) =>
        accountList([ANA, BIA].filter((item) => !query.status || item.active === (query.status === 'active'))),
      )
      vi.mocked(platformAccountsApi.setActive).mockImplementation(async (id, active) => ({ ...ANA, id, active }))
      const { user } = open('/admin/accounts?status=active')
      await user.click(await screen.findByRole('button', { name: 'Desativar Ana Souza' }))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Desativar conta' }))

      // Assert
      await findToast('Conta desativada.')
      const line = screen.getByRole('row', { name: /Ana Souza/ })
      expect(cellsOf(line)).toEqual([
        'Ana Souzaana.souza@exemplo.com',
        '16/12/2026',
        'Desativada',
        '12',
        '30',
        '31/12/2026',
        'Reativar',
      ])
    })

    it.each(FAILURES)('AC-15 · after %s with filters, they stay chosen and can be tried again', async (_, failure) => {
      // Arrange
      vi.mocked(platformAccountsApi.list).mockRejectedValueOnce(failure)
      const { user } = open('/admin/accounts?status=deactivated')
      await screen.findByText('Algo deu errado. Tente novamente em instantes.')

      // Act
      await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

      // Assert
      expect(await screen.findByText('Ana Souza')).toBeInTheDocument()
      expect(screen.getByLabelText('Situação')).toHaveTextContent('Desativadas')
      expect(called()).toEqual({ search: '', status: 'deactivated', page: 1, size: 10 })
    })
  })
})
