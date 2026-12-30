import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, appointmentsApi, billingApi, patientsApi, platformAccountsApi, platformTicketsApi, platformUsageApi, progressNotesApi, supportTicketsApi } from '@/lib/api'
import { account, accountList, adminTicketList, OPEN_TICKET, USAGE } from '@/pages/admin/fixtures'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { child } from '@/pages/patients/fixtures'
import { incomplete, NOT_STARTED } from '@/pages/records/fixtures'
import { ticketList } from '@/pages/support/fixtures'
import { renderAt } from '@/test/render'
import { Dashboard } from './Dashboard'

const signOut = vi.hoisted(() => vi.fn<() => Promise<void>>())
const role = vi.hoisted(() => ({ isAdmin: false }))

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Ana Souza' },
    isAdmin: role.isAdmin,
    isLoading: false,
    sessionEnded: false,
    signIn: vi.fn<() => Promise<void>>(),
    signOut,
  }),
}))

/** The header shown below 768 px, where the sidebar is hidden. */
const phoneHeader = () => screen.getAllByText('Agenda Psicológica').map((text) => text.closest('header')).find(Boolean)!
const sidebar = () => screen.getAllByText('Agenda Psicológica').map((text) => text.closest('aside')).find(Boolean)!

function renderDashboard(path: string) {
  return renderAt(path, '*', <Dashboard />)
}

// SPEC-005, "Contracts and integrations": the sidebar's "Agenda" leads to /schedule
describe('Dashboard', () => {
  beforeEach(() => {
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.spyOn(patientsApi, 'list').mockResolvedValue({ patients: [], total: 0, page: 1, size: 100 })
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
  })

  afterEach(() => {
    role.isAdmin = false
    signOut.mockReset()
    vi.restoreAllMocks()
  })

  it('opens the schedule for a psychologist who arrives at the start page', async () => {
    // Act
    renderDashboard('/')

    // Assert
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/schedule$/))
    expect(await screen.findByRole('heading', { name: 'Agenda' })).toBeInTheDocument()
  })

  it('shows the name of the product in the sidebar and in the mobile header', async () => {
    // Act
    renderDashboard('/schedule')

    // Assert
    await screen.findByRole('heading', { name: 'Agenda' })
    expect(screen.getAllByText('Favo')).toHaveLength(2)
    expect(screen.queryByText('Psycho')).not.toBeInTheDocument()
  })

  it('"Pacientes" in the sidebar leads to the patients, and "Agenda" back to the schedule', async () => {
    // Arrange
    const { user } = renderDashboard('/patients')
    await screen.findByRole('heading', { name: 'Pacientes' })

    // Act
    // The group "Agenda" of the sidebar is also a button: the menu item is the one that does not expand
    const item = screen.getAllByRole('button', { name: 'Agenda' }).find((button) => !button.hasAttribute('aria-expanded'))!
    await user.click(item)

    // Assert
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/schedule$/))
  })

  it('SPEC-008 · "Financeiro" in the sidebar leads to the finances', async () => {
    // Arrange
    const { user } = renderDashboard('/schedule')

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Financeiro' })[0])

    // Assert
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances$/))
    expect(await screen.findByRole('heading', { name: 'Financeiro' })).toBeInTheDocument()
  })

  it('SPEC-009 AC-16 · the menu asks before losing what was typed in the anamnesis', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    const { user } = renderDashboard('/patients/p2/anamnesis?model=child_adolescent')
    fireEvent.change(await screen.findByLabelText('Qual o nome da escola que estuda?'), { target: { value: 'Escola Azul' } })

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Financeiro' })[0])

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/patients\/p2\/anamnesis\?model=child_adolescent$/)
  })

  it('SPEC-009 AC-16 · signing out asks before losing what was typed in the anamnesis', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    const { user } = renderDashboard('/patients/p2/anamnesis?model=child_adolescent')
    fireEvent.change(await screen.findByLabelText('Qual o nome da escola que estuda?'), { target: { value: 'Escola Azul' } })
    await user.click(within(sidebar()).getByTitle('Sair'))

    // Act
    await user.click(screen.getByRole('button', { name: 'Sair' }))

    // Assert
    expect(await screen.findByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
  })

  it('#83 · the header of a phone signs out, after asking', async () => {
    // Arrange
    signOut.mockResolvedValue()
    const { user } = renderDashboard('/schedule')
    await screen.findByRole('heading', { name: 'Agenda' })
    await user.click(within(phoneHeader()).getByTitle('Sair'))
    const dialog = screen.getByRole('alertdialog', { name: 'Sair da conta' })

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Sair' }))

    // Assert
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('#83 · on a phone, a sign-out that fails says so', async () => {
    // Arrange
    signOut.mockRejectedValue(new Error('offline'))
    const { user } = renderDashboard('/schedule')
    await screen.findByRole('heading', { name: 'Agenda' })
    await user.click(within(phoneHeader()).getByTitle('Sair'))

    // Act
    await user.click(within(screen.getByRole('alertdialog', { name: 'Sair da conta' })).getByRole('button', { name: 'Sair' }))

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível sair. Verifique sua conexão e tente de novo.')
  })

  it('#83 · on a phone, the failure of a sign-out goes away on another page', async () => {
    // Arrange
    signOut.mockRejectedValue(new Error('offline'))
    vi.spyOn(supportTicketsApi, 'list').mockResolvedValue(ticketList())
    const { user } = renderDashboard('/schedule')
    await screen.findByRole('heading', { name: 'Agenda' })
    await user.click(within(phoneHeader()).getByTitle('Sair'))
    await user.click(within(screen.getByRole('alertdialog', { name: 'Sair da conta' })).getByRole('button', { name: 'Sair' }))
    await screen.findByRole('alert')

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Suporte' })[0])

    // Assert
    expect(await screen.findByRole('heading', { name: 'Suporte' })).toBeInTheDocument()
    expect(screen.queryByText('Não foi possível sair. Verifique sua conexão e tente de novo.')).not.toBeInTheDocument()
  })

  it('#83 · on a phone, signing out asks first about what was typed', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    const { user } = renderDashboard('/patients/p2/anamnesis?model=child_adolescent')
    fireEvent.change(await screen.findByLabelText('Qual o nome da escola que estuda?'), { target: { value: 'Escola Azul' } })
    await user.click(within(phoneHeader()).getByTitle('Sair'))

    // Act
    await user.click(within(screen.getByRole('alertdialog', { name: 'Sair da conta' })).getByRole('button', { name: 'Sair' }))

    // Assert
    expect(await screen.findByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
  })

  it('SPEC-011 AC-12 · the menu asks before losing the text of a progress note', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete())
    vi.spyOn(progressNotesApi, 'appointments').mockResolvedValue({ appointments: [] })
    const { user } = renderDashboard('/patients/p2/notes/new')
    fireEvent.change(await screen.findByLabelText('Evolução'), { target: { value: 'Falou da escola.' } })

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Financeiro' })[0])

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toHaveAccessibleDescription('O texto digitado será perdido.')
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/patients\/p2\/notes\/new$/)
  })

  it('SPEC-013 · "Suporte" in the sidebar leads to the tickets', async () => {
    // Arrange
    vi.spyOn(supportTicketsApi, 'list').mockResolvedValue(ticketList())
    const { user } = renderDashboard('/schedule')

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Suporte' })[0])

    // Assert
    expect(await screen.findByRole('heading', { name: 'Suporte' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/support$/)
  })

  it('SPEC-013 AC-12 · the menu asks before losing the text of a ticket', async () => {
    // Arrange
    const { user } = renderDashboard('/support/new')
    fireEvent.change(await screen.findByLabelText('Mensagem'), { target: { value: 'Texto' } })

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Financeiro' })[0])

    // Assert
    expect(await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/support\/new$/)
  })

  describe('as the platform admin', () => {
    beforeEach(() => {
      role.isAdmin = true
      vi.spyOn(platformAccountsApi, 'list').mockResolvedValue(accountList([account('c1', { name: 'Bia Lima' })]))
      vi.spyOn(platformTicketsApi, 'list').mockResolvedValue(adminTicketList())
      vi.spyOn(platformTicketsApi, 'get').mockResolvedValue(OPEN_TICKET)
    })

    it('SPEC-015 · "Chamados" opens the open tickets', async () => {
      // Arrange
      const { user } = renderDashboard('/admin/accounts')
      await screen.findByText('Bia Lima')

      // Act
      await user.click(screen.getAllByRole('button', { name: 'Chamados' })[0])

      // Assert
      expect(await screen.findByText('Nenhum chamado aberto.')).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/tickets$/)
    })

    it('SPEC-016 · "Uso" opens the usage numbers', async () => {
      // Arrange
      vi.spyOn(platformUsageApi, 'get').mockResolvedValue(USAGE)
      const { user } = renderDashboard('/admin/accounts')
      await screen.findByText('Bia Lima')

      // Act
      await user.click(screen.getAllByRole('button', { name: 'Uso' })[0])

      // Assert
      expect(await screen.findByText('Contas ativas')).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/usage$/)
    })

    it('SPEC-015 AC-11 · the menu asks before losing an answer', async () => {
      // Arrange
      const { user } = renderDashboard('/admin/tickets/t1')
      fireEvent.change(await screen.findByLabelText('Resposta'), { target: { value: 'Texto' } })

      // Act
      await user.click(screen.getAllByRole('button', { name: 'Contas' })[0])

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
      expect(screen.getAllByRole('button', { name: 'Contas' })).toHaveLength(2)
      for (const name of ['Agenda', 'Financeiro', 'Pacientes', 'Suporte']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
      expect(screen.getAllByTitle('Sair')).toHaveLength(2)
    })

    it.each(['/admin', '/schedule', '/patients', '/patients/p2/anamnesis', '/finances', '/support'])('SPEC-014 AC-12 · takes %s to the accounts', async (path) => {
      // Act
      renderDashboard(path)

      // Assert
      await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/admin\/accounts$/))
    })
  })

  it.each(['/admin', '/admin/accounts'])('SPEC-014 AC-11 · takes a psychologist from %s to the schedule', async (path) => {
    // Arrange
    const list = vi.spyOn(platformAccountsApi, 'list')

    // Act
    renderDashboard(path)

    // Assert
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(/^\/schedule$/))
    expect(list).not.toHaveBeenCalled()
  })

  it('SPEC-010 AC-14 · the menus and the headers stay out of the paper', () => {
    // Act
    const { container } = renderDashboard('/patients/p2/anamnesis')

    // Assert
    const layout = [...container.querySelectorAll('aside, header, nav:not(aside nav)')]
    expect(layout).toHaveLength(4)
    expect(layout.filter((element) => !element.classList.contains('print:!hidden'))).toEqual([])
  })
})
