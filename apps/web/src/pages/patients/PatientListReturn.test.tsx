import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Link, useNavigate } from 'react-router-dom'
import { ListMemoryProvider } from '@/components/ListMemoryProvider'
import { FROM_START } from '@/hooks/useListMemory'
import { anamnesesApi, appointmentsApi, authApi, billingApi, homeApi, patientsApi, progressNotesApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { renderApp } from '@/test/render-app'
import { wideScreen } from '@/test/wide-screen'
import { NOTHING } from '@/pages/home/fixtures'
import { adult, adultSummary, page } from './fixtures'
import { DrawerRoutes } from '@/pages/drawers'
import { PatientRoutes } from './PatientRoutes'

function App() {
  const navigate = useNavigate()
  return (
    <ListMemoryProvider>
      <button type="button" onClick={() => navigate(-1)}>
        Voltar do navegador
      </button>
      <Link to="/patients" state={FROM_START}>
        Menu Pacientes
      </Link>
      <Link to="/schedule">Menu Agenda</Link>
      <Link to="/patients/p1">Paciente do atendimento</Link>
      <PatientRoutes />
      <DrawerRoutes />
    </ListMemoryProvider>
  )
}

const path = () => screen.getByTestId('path').textContent
const searchField = () => screen.findByLabelText('Buscar paciente')

/** Page 2 of the patients found by "maria", and then the first one of them. */
async function openFromSearch() {
  const { user } = renderAt('/patients', '*', <App />)
  await user.type(await searchField(), 'maria')
  await waitFor(() => expect(patientsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'maria' })))
  await user.click(await screen.findByRole('button', { name: 'Próxima página' }))
  await screen.findByText('11 a 20 de 45')
  await user.click(screen.getByRole('link', { name: /Maria Oliveira/ }))
  await screen.findByRole('link', { name: 'Pacientes' })
  return user
}

describe('#144 · going back to the list of patients', () => {
  beforeEach(() => {
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => page([adultSummary], 45, query.page, query.size))
    vi.spyOn(patientsApi, 'get').mockResolvedValue(adult)
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const pending = () => new Promise<never>(() => {})
    vi.spyOn(anamnesesApi, 'get').mockImplementation(pending)
    vi.spyOn(progressNotesApi, 'list').mockImplementation(pending)
    vi.spyOn(billingApi, 'summary').mockImplementation(pending)
    vi.spyOn(billingApi, 'list').mockImplementation(pending)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('SPEC-023 AC-12 · "Agendar" opened from the patient and closed keeps the way back to the list', async () => {
    // Arrange
    const { user } = renderAt('/patients?status=all&page=2&size=20', '*', <App />)
    await user.click(await screen.findByRole('link', { name: /Maria Oliveira/ }))
    await user.click(await screen.findByRole('link', { name: 'Agendar' }))
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))

    // Act
    await user.click(await screen.findByRole('link', { name: 'Pacientes' }))

    // Assert
    expect(path()).toBe('/patients?status=all&page=2&size=20')
  })

  it('the link opens the page, the size and the filter she was on', async () => {
    // Arrange
    const { user } = renderAt('/patients?status=all&page=2&size=20', '*', <App />)
    await user.click(await screen.findByRole('link', { name: /Maria Oliveira/ }))

    // Act
    await user.click(await screen.findByRole('link', { name: 'Pacientes' }))

    // Assert
    expect(await screen.findByText('21 a 40 de 45')).toBeInTheDocument()
    expect(path()).toBe('/patients?status=all&page=2&size=20')
  })

  it.each([
    ['link', 'Pacientes'],
    ['button of the browser', 'Voltar do navegador'],
  ])('the %s brings back the search with its page', async (_, name) => {
    // Arrange
    const user = await openFromSearch()

    // Act
    await user.click(screen.getByText(name))

    // Assert
    expect(await searchField()).toHaveValue('maria')
    expect(await screen.findByText('11 a 20 de 45')).toBeInTheDocument()
    expect(patientsApi.list).toHaveBeenLastCalledWith({ search: 'maria', status: 'active', page: 2, size: 10 })
  })

  it('also after passing by another page of the patient, without the name in the address', async () => {
    // Arrange
    const user = await openFromSearch()
    await user.click(screen.getByRole('link', { name: 'Cadastro' }))
    await user.click(screen.getByRole('link', { name: 'Editar' }))
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))

    // Act
    await user.click(await screen.findByRole('link', { name: 'Pacientes' }))

    // Assert
    expect(await searchField()).toHaveValue('maria')
    expect(path()).toBe('/patients?page=2')
  })

  it('the menu also clears the search with the list open', async () => {
    // Arrange
    const { user } = renderAt('/patients', '*', <App />)
    await user.type(await searchField(), 'maria')
    await waitFor(() => expect(patientsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'maria' })))

    // Act
    await user.click(screen.getByRole('link', { name: 'Menu Pacientes' }))

    // Assert
    await waitFor(() => expect(screen.getByLabelText('Buscar paciente')).toHaveValue(''))
    await waitFor(() => expect(patientsApi.list).toHaveBeenLastCalledWith({ search: '', status: 'active', page: 1, size: 10 }))
  })

  it('the button of the browser inside the list opens the page before with the search it had', async () => {
    // Arrange
    const { user } = renderAt('/patients', '*', <App />)
    await user.click(await screen.findByRole('button', { name: 'Próxima página' }))
    await screen.findByText('11 a 20 de 45')
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    await screen.findByText('21 a 30 de 45')
    await user.type(await searchField(), 'maria')
    await waitFor(() => expect(patientsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'maria' })))

    // Act
    await user.click(screen.getByText('Voltar do navegador'))

    // Assert
    expect(await screen.findByText('11 a 20 de 45')).toBeInTheDocument()
    expect(await searchField()).toHaveValue('')
    expect(path()).toBe('/patients?page=2')
  })

  it('after another part of the app, the link opens the list from its start', async () => {
    // Arrange
    const user = await openFromSearch()
    await user.click(screen.getByRole('link', { name: 'Menu Agenda' }))
    await user.click(screen.getByRole('link', { name: 'Paciente do atendimento' }))

    // Act
    await user.click(await screen.findByRole('link', { name: 'Pacientes' }))

    // Assert
    expect(await searchField()).toHaveValue('')
    expect(path()).toBe('/patients')
  })

  it('after the sign-out, the next person does not see what was searched for, not even with the back button', async () => {
    // Arrange
    // The side menu signs out from the list itself
    wideScreen()
    const signedIn = (name: string) => ({
      accessToken: 'token',
      expiresIn: 900,
      user: { id: name, name, email: 'pessoa@exemplo.com', platformAdmin: false, account: { id: name, name, features: { seesPatients: true, subletsRooms: false } } },
    })
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn('Ana Souza'))
    vi.spyOn(authApi, 'signOut').mockResolvedValue({})
    vi.spyOn(authApi, 'signIn').mockResolvedValue(signedIn('Bia Lima'))
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    const { user } = renderApp('/patients')
    await user.type(await searchField(), 'maria')
    await waitFor(() => expect(patientsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'maria' })))
    await user.click(await screen.findByRole('button', { name: 'Próxima página' }))
    await screen.findByText('11 a 20 de 45')
    await user.click(screen.getByTitle('Sair'))
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    await user.type(await screen.findByLabelText('E-mail'), 'pessoa@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'Segura#2026')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    await screen.findByRole('heading', { name: /, Bia$/ })

    // Act
    await user.click(screen.getByRole('button', { name: 'Voltar do navegador' }))

    // Assert
    expect(await searchField()).toHaveValue('')
    expect(patientsApi.list).toHaveBeenLastCalledWith({ search: '', status: 'active', page: 1, size: 10 })
  }, 15_000)

  it('the menu opens the list from its start', async () => {
    // Arrange
    const user = await openFromSearch()

    // Act
    await user.click(screen.getByRole('link', { name: 'Menu Pacientes' }))

    // Assert
    expect(await searchField()).toHaveValue('')
    expect(await screen.findByText('1 a 10 de 45')).toBeInTheDocument()
  })
})
