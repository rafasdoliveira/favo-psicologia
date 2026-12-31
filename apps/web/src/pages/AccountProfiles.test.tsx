import type { SessionResponse } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authApi, homeApi, session } from '@/lib/api'
import { renderApp } from '@/test/render-app'
import { wideScreen } from '@/test/wide-screen'
import { NOTHING } from './home/fixtures'

const signedIn = (seesPatients: boolean, subletsRooms: boolean): SessionResponse => ({
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: {
    id: 'u1',
    name: 'Rita Moraes',
    email: 'rita@exemplo.com',
    platformAdmin: false,
    account: { id: 'a1', name: 'Espaço Ipê', features: { seesPatients, subletsRooms } },
  },
})
const items = () => within(screen.getByRole('navigation', { name: 'Menu' })).getAllByRole('link').map((link) => link.textContent)

// SPEC-032 · What each account sees
describe('the profiles of the account', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T13:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn(false, true))
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    session.clear()
  })

  it.each([
    ['sees patients', true, false, ['Início', 'Agenda', 'Pacientes', 'Financeiro', 'Salas', 'Suporte', 'RMRita Moraes']],
    ['sees patients and sublets', true, true, ['Início', 'Agenda', 'Pacientes', 'Financeiro', 'Salas', 'Clínica', 'Suporte', 'RMRita Moraes']],
    ['only sublets', false, true, ['Início', 'Ocupação', 'Salas', 'Locatários', 'Pedidos', 'Recebimentos', 'Suporte', 'EIEspaço Ipê']],
  ])('AC-9 · the side menu of who %s', async (_, seesPatients, subletsRooms, expected) => {
    // Arrange
    wideScreen()
    vi.mocked(authApi.refresh).mockResolvedValue(signedIn(seesPatients, subletsRooms))

    // Act
    renderApp('/support')

    // Assert
    await screen.findByRole('navigation', { name: 'Menu' })
    expect(items()).toEqual(expected)
  })

  it('AC-11 · the foot of the side menu has the name of the account', async () => {
    // Arrange
    wideScreen()

    // Act
    renderApp('/support')

    // Assert
    expect(await screen.findByRole('link', { name: 'Espaço Ipê: minha conta' })).toBeInTheDocument()
  })

  it.each([
    ['sees patients', true, false, ['Início', 'Agenda', 'Pacientes', 'Financeiro', 'Mais']],
    ['sees patients and sublets', true, true, ['Início', 'Agenda', 'Pacientes', 'Financeiro', 'Mais']],
    ['only sublets', false, true, ['Início', 'Ocupação', 'Salas', 'Pedidos', 'Mais']],
  ])('AC-9 · on the phone, the menu of who %s', async (_, seesPatients, subletsRooms, expected) => {
    // Arrange
    vi.mocked(authApi.refresh).mockResolvedValue(signedIn(seesPatients, subletsRooms))

    // Act
    renderApp('/more')

    // Assert
    await screen.findByRole('heading', { name: 'Mais' })
    expect(items()).toEqual(expected)
  })

  it('AC-11 · on the phone, "Mais" shows the account and what it does', async () => {
    // Act
    renderApp('/more')

    // Assert
    expect(await screen.findByText('Espaço Ipê')).toBeInTheDocument()
    expect(screen.getByText('Só aluga salas')).toBeInTheDocument()
  })

  it('AC-10 · the first page greets by the name of the account and asks for nothing of patients', async () => {
    // Act
    renderApp('/')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Bom dia, Espaço Ipê' })).toBeInTheDocument()
    expect(screen.getByText('Quarta, 30 de dezembro de 2026')).toBeInTheDocument()
    expect(homeApi.get).not.toHaveBeenCalled()
    expect(screen.queryByRole('link', { name: 'Novo atendimento' })).not.toBeInTheDocument()
  })

  it.each(['/schedule', '/schedule/new', '/patients', '/patients/p1', '/finances'])('AC-21 · %s opens the first page in its place', async (address) => {
    // Act
    renderApp(address)

    // Assert
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/home$/))
  })
})
