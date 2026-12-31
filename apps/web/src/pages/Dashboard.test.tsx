import { todayInSaoPaulo, weekDays } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, appointmentsApi, billingApi, homeApi, myAccountApi, patientsApi, platformAccountsApi, platformTicketsApi, platformUsageApi, progressNotesApi, supportTicketsApi } from '@/lib/api'
import { monthTitle, weekTitle } from '@/pages/schedule/grid'
import { account, accountList, adminTicketList, OPEN_TICKET, USAGE } from '@/pages/admin/fixtures'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { BUSY, NOTHING } from '@/pages/home/fixtures'
import { child } from '@/pages/patients/fixtures'
import { incomplete, NOT_STARTED } from '@/pages/records/fixtures'
import { ANSWERED, summary, ticketList } from '@/pages/support/fixtures'
import { renderAt } from '@/test/render'
import { wideScreen } from '@/test/wide-screen'
import { Dashboard } from './Dashboard'

const signOut = vi.hoisted(() => vi.fn<() => Promise<void>>())
const role = vi.hoisted(() => ({ isAdmin: false, name: 'Ana Souza' }))

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: role.name },
    isAdmin: role.isAdmin,
    seesPatients: !role.isAdmin,
    isLoading: false,
    sessionEnded: false,
    signIn: vi.fn<() => Promise<void>>(),
    signOut,
  }),
}))

const menu = () => within(screen.getByRole('navigation', { name: 'Menu' }))
const menuItems = () => within(screen.getByRole('navigation', { name: 'Menu' })).getAllByRole('link').map((item) => item.textContent)
const marked = () => menu().getAllByRole('link').filter((item) => item.getAttribute('aria-current') === 'page').map((item) => item.textContent)

const SIGN_OUT_FAILED = 'Não foi possível sair. Verifique sua conexão e tente de novo.'

function renderDashboard(path: string) {
  return renderAt(path, '*', <Dashboard />)
}

// SPEC-005, "Contracts and integrations": the menu's "Agenda" leads to /schedule
/** The title of the schedule on the computer, and of the schedule and the finances on the phone: the period shown. */
const WEEK_TITLE = weekTitle(weekDays(todayInSaoPaulo())[0], todayInSaoPaulo())
const PHONE_TITLE = monthTitle(todayInSaoPaulo(), todayInSaoPaulo())

describe('Dashboard', () => {
  beforeEach(() => {
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    vi.spyOn(patientsApi, 'list').mockResolvedValue({ patients: [], total: 0, page: 1, size: 100 })
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
  })

  afterEach(() => {
    role.isAdmin = false
    role.name = 'Ana Souza'
    signOut.mockReset()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('SPEC-021 AC-1 · opens the start page for a psychologist who arrives at /', async () => {
    // Act
    renderDashboard('/')

    // Assert
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/home$/))
    expect(await screen.findByRole('heading', { name: /, Ana$/ })).toBeInTheDocument()
  })

  it('"Pacientes" in the menu leads to the patients, and "Agenda" back to the schedule', async () => {
    // Arrange
    const { user } = renderDashboard('/patients')
    await screen.findByRole('heading', { name: 'Pacientes' })

    // Act
    await user.click(menu().getByRole('link', { name: 'Agenda' }))

    // Assert
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/schedule$/))
  })

  it('SPEC-008 · "Financeiro" in the menu leads to the finances', async () => {
    // Arrange
    const { user } = renderDashboard('/schedule')

    // Act
    await user.click(menu().getByRole('link', { name: 'Financeiro' }))

    // Assert
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances$/))
    expect(await screen.findByRole('heading', { name: PHONE_TITLE })).toBeInTheDocument()
  })

  it('SPEC-009 AC-16 · the menu asks before losing what was typed in the anamnesis', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    const { user } = renderDashboard('/patients/p2/anamnesis?model=child_adolescent')
    fireEvent.change(await screen.findByLabelText('Qual o nome da escola que estuda?'), { target: { value: 'Escola Azul' } })

    // Act
    await user.click(menu().getByRole('link', { name: 'Financeiro' }))

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/patients\/p2\/anamnesis\?model=child_adolescent$/)
  })

  it('SPEC-009 AC-16 · signing out asks before losing what was typed in the anamnesis', async () => {
    // Arrange
    wideScreen()
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    const { user } = renderDashboard('/patients/p2/anamnesis?model=child_adolescent')
    fireEvent.change(await screen.findByLabelText('Qual o nome da escola que estuda?'), { target: { value: 'Escola Azul' } })
    await user.click(screen.getByTitle('Sair'))

    // Act
    await user.click(screen.getByRole('button', { name: 'Sair' }))

    // Assert
    expect(await screen.findByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
  })

  describe('SPEC-020 · on the computer', () => {
    beforeEach(() => {
      wideScreen()
      vi.spyOn(supportTicketsApi, 'list').mockResolvedValue(ticketList())
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    })

    it('AC-6 · the side menu has the areas in order, without groups, and no header above the page', async () => {
      // Act
      const { container } = renderDashboard('/schedule')

      // Assert
      await screen.findByRole('heading', { name: WEEK_TITLE })
      expect(menuItems()).toEqual(['Início', 'Agenda', 'Pacientes', 'Financeiro', 'Salas', 'Suporte', 'ASAna Souza'])
      // No group to open and close: the only button is the one that signs out
      expect(menu().getAllByRole('button').map((button) => button.title)).toEqual(['Sair'])
      expect(container.querySelector('header')).toBeNull()
    })

    it.each([
      ['/patients/p2/anamnesis?model=child_adolescent', 'Pacientes'],
      ['/schedule', 'Agenda'],
      ['/support', 'Suporte'],
      ['/account', 'ASAna Souza'],
    ])('AC-8 · at %s only "%s" is marked', async (path, item) => {
      // Arrange
      vi.spyOn(myAccountApi, 'get').mockRejectedValue(new Error('offline'))

      // Act
      renderDashboard(path)

      // Assert
      await waitFor(() => expect(marked()).toEqual([item]))
      expect(menu().getAllByRole('link').filter((link) => link.classList.contains('bg-surface')).map((link) => link.textContent)).toEqual([item])
    })

    it('AC-9 · Enter opens the item that has the focus', async () => {
      // Arrange
      const { user } = renderDashboard('/schedule')
      await screen.findByRole('heading', { name: WEEK_TITLE })
      await user.tab()
      await user.tab()
      await user.tab()

      // Act
      await user.keyboard('{Enter}')

      // Assert
      await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/patients$/))
    })

    it('AC-9 · Tab goes through the whole menu in the order of the screen, each item with its outline', async () => {
      // Arrange
      const { user } = renderDashboard('/schedule')
      await screen.findByRole('heading', { name: WEEK_TITLE })
      const reached: Element[] = []

      // Act
      for (let i = 0; i < 8; i++) {
        await user.tab()
        reached.push(document.activeElement!)
      }

      // Assert
      expect(reached.map((item) => item.textContent || item.getAttribute('aria-label'))).toEqual(['Início', 'Agenda', 'Pacientes', 'Financeiro', 'Salas', 'Suporte', 'ASAna Souza', 'Sair'])
      for (const item of reached) expect(item).toHaveClass('focus-visible:ring-brand-on', 'focus-visible:ring-offset-brand')
    })

    it('AC-18 · a name of 200 characters is cut in the menu', async () => {
      // Arrange
      role.name = 'a'.repeat(200)

      // Act
      renderDashboard('/schedule')

      // Assert
      expect(await menu().findByText(role.name)).toHaveClass('min-w-0', 'truncate')
      expect(menu().getByRole('link', { name: `${role.name}: minha conta` })).toHaveClass('min-w-0')
    })

    it('SPEC-021 AC-19 · "Início" opens the start page and is marked there', async () => {
      // Arrange
      const { user } = renderDashboard('/schedule')

      // Act
      await user.click(menu().getByRole('link', { name: 'Início' }))

      // Assert
      await waitFor(() => expect(marked()).toEqual(['Início']))
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/home$/)
    })

    it('SPEC-021 AC-20 · the menu counts the notes to write and the patients who owe', async () => {
      // Arrange
      vi.mocked(homeApi.get).mockResolvedValue(BUSY)

      // Act
      renderDashboard('/schedule')

      // Assert
      expect(await menu().findByRole('link', { name: /^Início ?, 2 evoluções a escrever$/ })).toHaveTextContent(/^Início2/)
      expect(menu().getByRole('link', { name: /^Financeiro ?, 3 pacientes com pagamento pendente$/ })).toHaveTextContent(/^Financeiro3/)
    })

    it('SPEC-021 AC-20 · with nothing to do the menu has no number', async () => {
      // Act
      renderDashboard('/home')

      // Assert
      expect(await screen.findByText('Nenhuma evolução a escrever.')).toBeInTheDocument()
      expect(menuItems()).toEqual(['Início', 'Agenda', 'Pacientes', 'Financeiro', 'Salas', 'Suporte', 'ASAna Souza'])
    })

    it('SPEC-021 AC-21 · the menu shows the next session on the other pages', async () => {
      // Arrange
      vi.mocked(homeApi.get).mockResolvedValue(BUSY)

      // Act
      renderDashboard('/schedule')

      // Assert
      const next = await screen.findByRole('region', { name: 'Próximo atendimento' })
      expect(next).toHaveTextContent('Próximo, às 14:00Lívia BarretoAbrir ficha')
      expect(within(next).getByRole('link', { name: 'Abrir ficha' })).toHaveAttribute('href', '/patients/p3')
    })

    it('SPEC-021 AC-21 · without a next session the menu has nothing in its place', async () => {
      // Arrange
      vi.mocked(homeApi.get).mockResolvedValue({ ...BUSY, next: null })

      // Act
      renderDashboard('/schedule')

      // Assert
      expect(await menu().findByText('2')).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Próximo atendimento' })).not.toBeInTheDocument()
    })

    it('SPEC-021 AC-20 · while it is not known the menu has no number', async () => {
      // Arrange
      vi.mocked(homeApi.get).mockReturnValue(new Promise(() => {}))

      // Act
      renderDashboard('/home')

      // Assert
      expect(await screen.findByText('Carregando...')).toBeInTheDocument()
      expect(menuItems().slice(0, 4)).toEqual(['Início', 'Agenda', 'Pacientes', 'Financeiro'])
    })

    it('SPEC-021 AC-21 · the start page has the next session only once', async () => {
      // Arrange
      vi.mocked(homeApi.get).mockResolvedValue(BUSY)

      // Act
      renderDashboard('/home')

      // Assert
      expect(await screen.findByRole('heading', { name: 'Seu próximo atendimento, às 14:00' })).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Próximo atendimento' })).not.toBeInTheDocument()
    })

    it('AC-13 · "/more" leads to the first page of the menu', async () => {
      // Act
      renderDashboard('/more')

      // Assert
      await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/home$/))
    })
  })

  describe('SPEC-020 · on the phone', () => {
    it('AC-10 · the menu at the bottom has the areas and "Mais", and there is no header', async () => {
      // Act
      const { container } = renderDashboard('/schedule')

      // Assert
      await screen.findByRole('heading', { name: PHONE_TITLE })
      expect(menuItems()).toEqual(['Início', 'Agenda', 'Pacientes', 'Financeiro', 'Mais'])
      expect(marked()).toEqual(['Agenda'])
      expect(container.querySelector('header, aside')).toBeNull()
    })

    it('AC-11 · "Mais" opens the page with the name, the support, the account and "Sair"', async () => {
      // Arrange
      const { user } = renderDashboard('/schedule')

      // Act
      await user.click(menu().getByRole('link', { name: 'Mais' }))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Mais', level: 1 })).toBeInTheDocument()
      const page = within(screen.getByRole('main'))
      expect(page.getByText('Ana Souza')).toBeInTheDocument()
      expect(page.getByRole('link', { name: 'Suporte' })).toHaveAttribute('href', '/support')
      expect(page.getByRole('link', { name: 'Minha conta' })).toHaveAttribute('href', '/account')
      expect(page.getByRole('button', { name: 'Sair' })).toBeInTheDocument()
    })

    it.each(['/more', '/support', '/account'])('AC-11 · "Mais" is the marked item at %s', async (path) => {
      // Arrange
      vi.spyOn(supportTicketsApi, 'list').mockResolvedValue(ticketList())
      vi.spyOn(myAccountApi, 'get').mockRejectedValue(new Error('offline'))

      // Act
      renderDashboard(path)

      // Assert
      await waitFor(() => expect(marked()).toEqual(['Mais']))
    })

    it('AC-18 · a name of 200 characters is cut in "Mais"', async () => {
      // Arrange
      role.name = 'a'.repeat(200)

      // Act
      renderDashboard('/more')

      // Assert
      expect(await screen.findByText(role.name)).toHaveClass('truncate')
    })

    it('another page opens at its top', async () => {
      // Arrange
      const { user } = renderDashboard('/schedule')
      await screen.findByRole('heading', { name: PHONE_TITLE })
      screen.getByRole('main').scrollTop = 300

      // Act
      await user.click(menu().getByRole('link', { name: 'Pacientes' }))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Pacientes' })).toBeInTheDocument()
      expect(screen.getByRole('main').scrollTop).toBe(0)
    })

    it('SPEC-024 AC-6 · writing in the ticket shown by itself, which goes to the address, does not move the page', async () => {
      // Arrange
      wideScreen()
      vi.spyOn(supportTicketsApi, 'list').mockResolvedValue(ticketList([summary('t1')]))
      vi.spyOn(supportTicketsApi, 'get').mockResolvedValue(ANSWERED)
      const { user } = renderDashboard('/support')
      const reply = await screen.findByLabelText('Sua resposta')
      screen.getByRole('main').scrollTop = 300

      // Act
      await user.type(reply, 'O')

      // Assert
      await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/support/t1'))
      expect(screen.getByRole('main').scrollTop).toBe(300)
    })

    it('AC-14 · "Sair" asks before ending the session', async () => {
      // Arrange
      signOut.mockResolvedValue()
      const { user } = renderDashboard('/more')

      // Act
      await user.click(screen.getByTitle('Sair'))

      // Assert
      const question = within(screen.getByRole('alertdialog', { name: 'Sair da conta?' }))
      expect(question.getByText('Para voltar, você precisará entrar de novo com e-mail e senha.')).toBeInTheDocument()
      expect(question.getAllByRole('button').map((button) => button.textContent)).toEqual(['Sair', 'Voltar'])
      expect(signOut).not.toHaveBeenCalled()
    })

    it('AC-14 · the answer "Sair" ends the session', async () => {
      // Arrange
      signOut.mockResolvedValue()
      const { user } = renderDashboard('/more')
      await user.click(screen.getByTitle('Sair'))

      // Act
      await user.click(screen.getByRole('button', { name: 'Sair' }))

      // Assert
      expect(signOut).toHaveBeenCalledOnce()
    })

    it('AC-14 · a sign-out that fails says so', async () => {
      // Arrange
      signOut.mockRejectedValue(new Error('offline'))
      const { user } = renderDashboard('/more')
      await user.click(screen.getByTitle('Sair'))

      // Act
      await user.click(screen.getByRole('button', { name: 'Sair' }))

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_OUT_FAILED)
    })

    it('AC-14 · the failure of a sign-out goes away on another page', async () => {
      // Arrange
      signOut.mockRejectedValue(new Error('offline'))
      const { user } = renderDashboard('/more')
      await user.click(screen.getByTitle('Sair'))
      await user.click(screen.getByRole('button', { name: 'Sair' }))
      await screen.findByRole('alert')

      // Act
      await user.click(menu().getByRole('link', { name: 'Agenda' }))

      // Assert
      expect(await screen.findByRole('heading', { name: PHONE_TITLE })).toBeInTheDocument()
      expect(screen.queryByText(SIGN_OUT_FAILED)).not.toBeInTheDocument()
    })

    it('AC-17 · "Mais" asks before losing what was typed', async () => {
      // Arrange
      vi.spyOn(supportTicketsApi, 'get').mockResolvedValue(ANSWERED)
      const { user } = renderDashboard('/support/t1')
      fireEvent.change(await screen.findByLabelText('Sua resposta'), { target: { value: 'Texto' } })

      // Act
      await user.click(menu().getByRole('link', { name: 'Mais' }))

      // Assert
      expect(await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/support\/t1$/)
    })
  })

  it('SPEC-011 AC-12 · the menu asks before losing the text of a progress note', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete())
    vi.spyOn(progressNotesApi, 'appointments').mockResolvedValue({ appointments: [] })
    const { user } = renderDashboard('/patients/p2/notes/new')
    fireEvent.change(await screen.findByLabelText('Evolução'), { target: { value: 'Falou da escola.' } })

    // Act
    await user.click(menu().getByRole('link', { name: 'Financeiro' }))

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toHaveAccessibleDescription('O texto digitado será perdido.')
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/patients\/p2\/notes\/new$/)
  })

  it('SPEC-013 · "Suporte" in the side menu leads to the tickets', async () => {
    // Arrange
    wideScreen()
    vi.spyOn(supportTicketsApi, 'list').mockResolvedValue(ticketList())
    const { user } = renderDashboard('/schedule')

    // Act
    await user.click(menu().getByRole('link', { name: 'Suporte' }))

    // Assert
    expect(await screen.findByRole('heading', { name: 'Suporte' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/support$/)
  })

  it('SPEC-013 AC-12 · the menu asks before losing the text of a ticket', async () => {
    // Arrange
    vi.spyOn(supportTicketsApi, 'get').mockResolvedValue(ANSWERED)
    const { user } = renderDashboard('/support/t1')
    fireEvent.change(await screen.findByLabelText('Sua resposta'), { target: { value: 'Texto' } })

    // Act
    await user.click(menu().getByRole('link', { name: 'Financeiro' }))

    // Assert
    expect(await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/support\/t1$/)
  })

  describe('as the platform admin', () => {
    beforeEach(() => {
      role.isAdmin = true
      vi.spyOn(platformAccountsApi, 'list').mockResolvedValue(accountList([account('c1', { name: 'Bia Lima' })]))
      vi.spyOn(platformTicketsApi, 'list').mockResolvedValue(adminTicketList())
      vi.spyOn(platformTicketsApi, 'get').mockResolvedValue(OPEN_TICKET)
    })

    it('SPEC-015 · "Chamados" opens the tickets', async () => {
      // Arrange
      const { user } = renderDashboard('/admin/accounts')
      await screen.findByText('Bia Lima')

      // Act
      await user.click(menu().getByRole('link', { name: 'Chamados' }))

      // Assert
      expect(await screen.findByText('Nenhum chamado ainda')).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/tickets$/)
    })

    it('SPEC-016 · "Uso" opens the usage numbers', async () => {
      // Arrange
      vi.spyOn(platformUsageApi, 'get').mockResolvedValue(USAGE)
      const { user } = renderDashboard('/admin/accounts')
      await screen.findByText('Bia Lima')

      // Act
      await user.click(menu().getByRole('link', { name: 'Uso' }))

      // Assert
      expect(await screen.findByText('Contas ativas')).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/usage$/)
    })

    it('SPEC-015 AC-11 · the menu asks before losing an answer', async () => {
      // Arrange
      const { user } = renderDashboard('/admin/tickets/t1')
      fireEvent.change(await screen.findByLabelText('Resposta'), { target: { value: 'Texto' } })

      // Act
      await user.click(menu().getByRole('link', { name: 'Contas' }))

      // Assert
      expect(await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/tickets\/t1$/)
    })

    it('SPEC-014 AC-1 · opens the accounts, with only the menu of the admin', async () => {
      // Act
      renderDashboard('/')

      // Assert
      expect(await screen.findByText('Bia Lima')).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/accounts$/)
      expect(menuItems()).toEqual(['Contas', 'Chamados', 'Uso'])
    })

    it('SPEC-020 AC-7 · the side menu has only the places of the admin, with the name and "Sair"', async () => {
      // Arrange
      wideScreen()

      // Act
      renderDashboard('/admin/accounts')

      // Assert
      expect(await screen.findByText('Bia Lima')).toBeInTheDocument()
      expect(menuItems()).toEqual(['Contas', 'Chamados', 'Uso'])
      expect(menu().getByText('Ana Souza')).toBeInTheDocument()
      expect(menu().getByRole('button', { name: 'Sair' })).toBeInTheDocument()
    })

    it('SPEC-020 AC-12 · on the phone, "Sair" is in the menu at the bottom', async () => {
      // Act
      renderDashboard('/admin/accounts')

      // Assert
      expect(await screen.findByText('Bia Lima')).toBeInTheDocument()
      expect(menuItems()).toEqual(['Contas', 'Chamados', 'Uso'])
      expect(menu().getByRole('button', { name: 'Sair' })).toHaveTextContent('Sair')
    })

    it('SPEC-020 AC-17 · on the phone, signing out asks first about what was typed', async () => {
      // Arrange
      const { user } = renderDashboard('/admin/tickets/t1')
      fireEvent.change(await screen.findByLabelText('Resposta'), { target: { value: 'Texto' } })
      await user.click(screen.getByTitle('Sair'))

      // Act
      await user.click(screen.getByRole('button', { name: 'Sair' }))

      // Assert
      expect(await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })).toBeInTheDocument()
      expect(signOut).not.toHaveBeenCalled()
    })

    it.each(['/admin', '/home', '/schedule', '/patients', '/patients/p2/anamnesis', '/finances', '/support', '/more'])('SPEC-014 AC-12 · takes %s to the accounts', async (path) => {
      // Act
      renderDashboard(path)

      // Assert
      await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/accounts$/))
    })
  })

  it.each(['/admin', '/admin/accounts'])('SPEC-014 AC-11 · takes a psychologist from %s to the start page', async (path) => {
    // Arrange
    const list = vi.spyOn(platformAccountsApi, 'list')

    // Act
    renderDashboard(path)

    // Assert
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/home$/))
    expect(list).not.toHaveBeenCalled()
  })

  it.each([
    ['computer', 'aside'],
    ['phone', 'nav'],
  ])('SPEC-020 AC-5 · the menu of the %s stays out of the paper', (screenSize, element) => {
    // Arrange
    if (screenSize === 'computer') wideScreen()

    // Act
    const { container } = renderDashboard('/patients/p2/anamnesis')

    // Assert
    expect(container.querySelector(element)).toHaveClass('print:!hidden')
  })

  it('SPEC-020 AC-5 · on paper the page is white and goes on for as many sheets as it needs', () => {
    // Act
    renderDashboard('/patients/p2/anamnesis')

    // Assert
    const page = screen.getByRole('main')
    expect(page).toHaveClass('print:overflow-visible')
    expect(page.parentElement).toHaveClass('print:bg-white', 'print:h-auto', 'print:overflow-visible')
  })
})
