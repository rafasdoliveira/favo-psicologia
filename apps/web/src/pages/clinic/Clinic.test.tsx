import { AUTH_MESSAGES, CLINIC_MESSAGES } from '@favo/shared'
import type { SessionResponse } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, homeApi, session } from '@/lib/api'
import { clinicApi } from '@/lib/clinic-api'
import { NOTHING } from '@/pages/home/fixtures'
import { OFFLINE } from '@/pages/schedule/test-support'
import { renderApp } from '@/test/render-app'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { PLACE, renter, room } from './fixtures'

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
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const location = () => screen.getByTestId('location')
const save = (user: UserEvent, name = 'Salvar') => user.click(screen.getByRole('button', { name }))
const cells = (row: HTMLElement) => [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')].map((cell) => cell.textContent)
const drawer = (name: string) => screen.findByRole('dialog', { name })

function fillPlace() {
  fill('CEP', '04000000')
  fill('Número', '300')
  fill('Rua', 'Rua Ilustração')
  fill('Bairro', 'Vila Mariana')
  fill('Cidade', 'São Paulo')
}

// SPEC-033 · The place, the rooms and the renters
describe('the clinic', () => {
  beforeEach(() => {
    wideScreen()
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn(false, true))
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    vi.spyOn(clinicApi, 'place').mockResolvedValue({ place: PLACE, photos: [] })
    vi.spyOn(clinicApi, 'rooms').mockResolvedValue({ hasPlace: true, rooms: [room()] })
    vi.spyOn(clinicApi, 'renters').mockResolvedValue({ renters: [renter()] })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    session.clear()
  })

  describe('the place', () => {
    it('AC-1 · starts with the name of the account', async () => {
      // Arrange
      vi.mocked(clinicApi.place).mockResolvedValue({ place: null, photos: [] })

      // Act
      renderApp('/clinic/place')

      // Assert
      expect(await screen.findByLabelText('Nome do local')).toHaveValue('Espaço Ipê')
      expect(screen.getByRole('heading', { name: 'Dados do local', level: 1 })).toBeInTheDocument()
      expect(screen.getByText('É o que aparece para quem procura uma sala.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Salvar e cadastrar sala' })).toBeInTheDocument()
    })

    it('AC-2 · the first save goes on to the first room', async () => {
      // Arrange
      vi.mocked(clinicApi.place).mockResolvedValue({ place: null, photos: [] })
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: false, rooms: [] })
      const savePlace = vi.spyOn(clinicApi, 'savePlace').mockImplementation(() => {
        vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [] })
        return Promise.resolve({ place: PLACE, photos: [] })
      })
      const { user } = renderApp('/clinic/place')
      await screen.findByLabelText('Nome do local')
      fillPlace()
      await user.click(screen.getByLabelText('Estado'))
      await user.click(await screen.findByRole('option', { name: 'SP' }))
      await user.click(screen.getByRole('checkbox', { name: 'Recepção' }))

      // Act
      await save(user, 'Salvar e cadastrar sala')

      // Assert
      expect(await drawer('Nova sala')).toBeInTheDocument()
      expect(await findToast(CLINIC_MESSAGES.placeSaved)).toBeInTheDocument()
      expect(savePlace).toHaveBeenCalledWith(PLACE)
    })

    it('AC-3 · correcting it goes back to the rooms', async () => {
      // Arrange
      const savePlace = vi.spyOn(clinicApi, 'savePlace').mockResolvedValue({ place: { ...PLACE, number: '301' }, photos: [] })
      const { user } = renderApp('/clinic/rooms')
      await user.click(await screen.findByRole('link', { name: 'Dados do local' }))
      await screen.findByLabelText('Número')
      fill('Número', '301')

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(location()).toHaveTextContent(/^\/clinic\/rooms$/))
      expect(await findToast(CLINIC_MESSAGES.placeSaved)).toBeInTheDocument()
      expect(savePlace).toHaveBeenCalledWith({ ...PLACE, number: '301' })
      expect(screen.getByRole('heading', { name: 'Salas' })).toHaveFocus()
    })

    it('AC-3 · saved after she left the page, does not take her back', async () => {
      // Arrange
      let answer = () => {}
      vi.spyOn(clinicApi, 'savePlace').mockReturnValue(new Promise((resolve) => (answer = () => resolve({ place: PLACE, photos: [] }))))
      const { user } = renderApp('/clinic/renters')
      await user.click(await screen.findByRole('link', { name: 'Salas' }))
      await user.click(await screen.findByRole('link', { name: 'Dados do local' }))
      await screen.findByLabelText('Número')
      await save(user)
      await user.click(screen.getByRole('button', { name: 'Voltar do navegador' }))
      await user.click(screen.getByRole('link', { name: 'Locatários' }))

      // Act
      answer()

      // Assert
      expect(await findToast(CLINIC_MESSAGES.placeSaved)).toBeInTheDocument()
      expect(location()).toHaveTextContent('/clinic/renters')
    })

    it('AC-4 · says what is wrong under each field, and keeps what was typed', async () => {
      // Arrange
      vi.mocked(clinicApi.place).mockResolvedValue({ place: null, photos: [] })
      const savePlace = vi.spyOn(clinicApi, 'savePlace')
      const { user } = renderApp('/clinic/place')
      await screen.findByLabelText('Nome do local')
      fill('CEP', '0400')

      // Act
      await save(user, 'Salvar e cadastrar sala')

      // Assert
      expect(screen.getByLabelText('CEP')).toHaveAccessibleDescription(CLINIC_MESSAGES.zipCode)
      expect(screen.getByLabelText('CEP')).toHaveValue('0400')
      expect(screen.getByLabelText('Número')).toHaveAccessibleDescription(CLINIC_MESSAGES.number)
      expect(screen.getByLabelText('Rua')).toHaveAccessibleDescription(CLINIC_MESSAGES.street)
      expect(screen.getByLabelText('Bairro')).toHaveAccessibleDescription(CLINIC_MESSAGES.district)
      expect(screen.getByLabelText('Cidade')).toHaveAccessibleDescription(CLINIC_MESSAGES.city)
      expect(screen.getByLabelText('Estado')).toHaveAccessibleDescription(CLINIC_MESSAGES.state)
      expect(savePlace).not.toHaveBeenCalled()
    })

    it('AC-5 · shows the CEP with its hyphen', async () => {
      // Act
      renderApp('/clinic/place')

      // Assert
      expect(await screen.findByLabelText('CEP')).toHaveValue('04000-000')
    })

    it('AC-22 · asks before the menu takes what was typed', async () => {
      // Arrange
      const { user } = renderApp('/clinic/place')
      await screen.findByLabelText('Número')
      fill('Número', '301')

      // Act
      await user.click(screen.getByRole('link', { name: 'Locatários' }))

      // Assert
      expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
      expect(location()).toHaveTextContent('/clinic/place')
    })

    it('AC-23 · a failure when saving keeps what was typed', async () => {
      // Arrange
      vi.spyOn(clinicApi, 'savePlace').mockRejectedValue(OFFLINE)
      const { user } = renderApp('/clinic/place')
      await screen.findByLabelText('Número')
      fill('Número', '301')

      // Act
      await save(user)

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
      expect(screen.getByLabelText('Número')).toHaveValue('301')
    })
  })

  describe('the rooms', () => {
    it('AC-6 · asks for the place first', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: false, rooms: [] })
      const { user } = renderApp('/clinic/rooms')
      await screen.findByText(CLINIC_MESSAGES.placeFirst)

      // Act
      await user.click(screen.getByRole('link', { name: 'Cadastrar local' }))

      // Assert
      expect(location()).toHaveTextContent('/clinic/place')
    })

    it('AC-6 · the form of a new room, opened by its address, also leads to the place', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: false, rooms: [] })

      // Act
      renderApp('/clinic/rooms/new')

      // Assert
      await waitFor(() => expect(location()).toHaveTextContent('/clinic/place'))
    })

    it('AC-7 · says there is no room yet', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [] })

      // Act
      renderApp('/clinic/rooms')

      // Assert
      expect(await screen.findByText(CLINIC_MESSAGES.noRooms)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Nova sala' })).toBeInTheDocument()
    })

    it('AC-8 · registers a room, which the list then shows', async () => {
      // Arrange
      const created = room({ id: 'r5', name: 'Sala 5', amenities: [] })
      const createRoom = vi.spyOn(clinicApi, 'createRoom').mockImplementation(() => {
        vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [created] })
        return Promise.resolve(created)
      })
      const { user } = renderApp('/clinic/rooms')
      await user.click(await screen.findByRole('link', { name: 'Nova sala' }))
      await drawer('Nova sala')
      fill('Nome', 'Sala 5')
      fill('Pessoas', '3')
      fill('Valor por hora', '45,00')
      fill('Valor por turno', '150,00')

      // Act
      await save(user)

      // Assert
      expect(await findToast(CLINIC_MESSAGES.roomCreated)).toBeInTheDocument()
      const row = await screen.findByRole('row', { name: /Sala 5/ })
      expect(cells(row).map((text) => text?.replace(/\s/g, ' '))).toEqual(['Sala 5', 'até 3', 'R$ 45,00', 'R$ 150,00', 'Ativa', 'Editar'])
      expect(createRoom).toHaveBeenCalledWith({ name: 'Sala 5', seats: 3, hourlyPrice: '45.00', shiftPrice: '150.00', amenities: [], listed: true, outOfUse: false })
    })

    it('AC-9 · a room for five people or more is for a group', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ seats: 10 })] })

      // Act
      renderApp('/clinic/rooms')

      // Assert
      expect(await screen.findByRole('cell', { name: 'grupo, até 10' })).toBeInTheDocument()
    })

    it('AC-10 · the price it does not have is a dash', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ shiftPrice: null })] })

      // Act
      renderApp('/clinic/rooms')

      // Assert
      expect(await screen.findByRole('cell', { name: '—' })).toBeInTheDocument()
    })

    it('AC-11 · a name already used is refused under the field', async () => {
      // Arrange
      vi.spyOn(clinicApi, 'createRoom').mockRejectedValue(new ApiRequestError(409, CLINIC_MESSAGES.roomNameTaken, { message: CLINIC_MESSAGES.roomNameTaken, fields: { name: CLINIC_MESSAGES.roomNameTaken } }))
      const { user } = renderApp('/clinic/rooms/new')
      await drawer('Nova sala')
      fill('Nome', ' sala 1 ')
      fill('Pessoas', '3')
      fill('Valor por hora', '45')

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveAccessibleDescription(CLINIC_MESSAGES.roomNameTaken))
      expect(screen.getByLabelText('Pessoas')).toHaveValue('3')
    })

    it('AC-12 · corrects a room', async () => {
      // Arrange
      const updateRoom = vi.spyOn(clinicApi, 'updateRoom').mockResolvedValue(room({ seats: 4 }))
      const { user } = renderApp('/clinic/rooms')
      await user.click(await screen.findByRole('link', { name: 'Editar Sala 1' }))
      await drawer('Editar sala')
      fill('Pessoas', '4')

      // Act
      await save(user)

      // Assert
      expect(await findToast(CLINIC_MESSAGES.roomUpdated)).toBeInTheDocument()
      const { id, photos: _photos, ...input } = room({ seats: 4 })
      expect(updateRoom).toHaveBeenCalledWith(id, input)
    })

    it('AC-13 · puts a room out of use, without a way to delete it', async () => {
      // Arrange
      const updateRoom = vi.spyOn(clinicApi, 'updateRoom').mockImplementation(() => {
        vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ outOfUse: true })] })
        return Promise.resolve(room({ outOfUse: true }))
      })
      const { user } = renderApp('/clinic/rooms/r1/edit')
      await user.click(await screen.findByRole('checkbox', { name: 'Fora de uso' }))

      // Act
      await save(user)

      // Assert
      expect(await screen.findByRole('cell', { name: 'Fora de uso' })).toBeInTheDocument()
      expect(updateRoom).toHaveBeenCalledWith('r1', expect.objectContaining({ outOfUse: true }))
      expect(screen.queryByRole('button', { name: /excluir|apagar/i })).not.toBeInTheDocument()
    })

    it('AC-13 · puts a room back in use', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ outOfUse: true })] })
      const updateRoom = vi.spyOn(clinicApi, 'updateRoom').mockResolvedValue(room())
      const { user } = renderApp('/clinic/rooms/r1/edit')
      await user.click(await screen.findByRole('checkbox', { name: 'Fora de uso' }))

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(updateRoom).toHaveBeenCalledWith('r1', expect.objectContaining({ outOfUse: false })))
    })

    it('AC-14 · says what is wrong under each field', async () => {
      // Arrange
      const createRoom = vi.spyOn(clinicApi, 'createRoom')
      const { user } = renderApp('/clinic/rooms/new')
      await drawer('Nova sala')
      fill('Pessoas', '101')

      // Act
      await save(user)

      // Assert
      expect(screen.getByLabelText('Nome')).toHaveAccessibleDescription(CLINIC_MESSAGES.roomName)
      expect(screen.getByLabelText('Pessoas')).toHaveAccessibleDescription(CLINIC_MESSAGES.seats)
      expect(screen.getByLabelText('Pessoas')).toHaveValue('101')
      expect(screen.getByLabelText('Valor por hora')).toHaveAccessibleDescription(CLINIC_MESSAGES.noPrice)
      expect(createRoom).not.toHaveBeenCalled()
    })

    it('AC-22 · asks before closing a form with something typed', async () => {
      // Arrange
      const { user } = renderApp('/clinic/rooms/new')
      await drawer('Nova sala')
      fill('Nome', 'Sala 5')

      // Act
      await user.click(screen.getByRole('button', { name: 'Cancelar' }))

      // Assert
      expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
    })
  })

  describe('the renters', () => {
    it('AC-15 · says there is none yet', async () => {
      // Arrange
      vi.mocked(clinicApi.renters).mockResolvedValue({ renters: [] })

      // Act
      renderApp('/clinic/renters')

      // Assert
      expect(await screen.findByText(CLINIC_MESSAGES.noRenters)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Novo locatário' })).toBeInTheDocument()
    })

    it('AC-16 · registers a renter, which the list then shows', async () => {
      // Arrange
      const created = renter({ id: 'l2', name: 'Lucas Prado', crp: '06/678901', phone: '11912341105', email: 'lucas@exemplo.com' })
      const createRenter = vi.spyOn(clinicApi, 'createRenter').mockImplementation(() => {
        vi.mocked(clinicApi.renters).mockResolvedValue({ renters: [created] })
        return Promise.resolve(created)
      })
      const { user } = renderApp('/clinic/renters')
      await user.click(await screen.findByRole('link', { name: 'Novo locatário' }))
      await drawer('Novo locatário')
      fill('Nome completo', 'Lucas Prado')
      fill('CRP', '06/678901')
      fill('Telefone', '11912341105')
      fill('E-mail', 'lucas@exemplo.com')

      // Act
      await save(user)

      // Assert
      expect(await findToast(CLINIC_MESSAGES.renterCreated)).toBeInTheDocument()
      const row = await screen.findByRole('row', { name: /Lucas Prado/ })
      expect(cells(row)).toEqual(['Lucas Prado', '06/678901', '(11) 91234-1105', 'Só registro', 'Editar'])
      expect(createRenter).toHaveBeenCalledWith({ name: 'Lucas Prado', crp: '06/678901', phone: '11912341105', email: 'lucas@exemplo.com' })
    })

    it('AC-17 · accepts only the name', async () => {
      // Arrange
      const createRenter = vi.spyOn(clinicApi, 'createRenter').mockResolvedValue(renter())
      const { user } = renderApp('/clinic/renters/new')
      await drawer('Novo locatário')
      fill('Nome completo', 'Lucas Prado')

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(createRenter).toHaveBeenCalledWith({ name: 'Lucas Prado', crp: null, phone: null, email: null }))
    })

    it('AC-17 · what was not registered is a dash', async () => {
      // Arrange
      vi.mocked(clinicApi.renters).mockResolvedValue({ renters: [renter({ crp: null, phone: null })] })

      // Act
      renderApp('/clinic/renters')

      // Assert
      expect(cells(await screen.findByRole('row', { name: /Bianca Torres/ }))).toEqual(['Bianca Torres', '—', '—', 'Só registro', 'Editar'])
    })

    it('AC-18 · a CRP already registered is refused under the field', async () => {
      // Arrange
      vi.spyOn(clinicApi, 'createRenter').mockRejectedValue(new ApiRequestError(409, CLINIC_MESSAGES.crpTaken, { message: CLINIC_MESSAGES.crpTaken, fields: { crp: CLINIC_MESSAGES.crpTaken } }))
      const { user } = renderApp('/clinic/renters/new')
      await drawer('Novo locatário')
      fill('Nome completo', 'Lucas Prado')
      fill('CRP', '06/4700')

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(screen.getByLabelText('CRP')).toHaveAccessibleDescription(CLINIC_MESSAGES.crpTaken))
    })

    it('AC-20 · corrects a renter', async () => {
      // Arrange
      const updateRenter = vi.spyOn(clinicApi, 'updateRenter').mockResolvedValue(renter())
      const { user } = renderApp('/clinic/renters')
      await user.click(await screen.findByRole('link', { name: 'Editar Bianca Torres' }))
      await drawer('Editar locatário')
      fill('Telefone', '11912349999')

      // Act
      await save(user)

      // Assert
      expect(await findToast(CLINIC_MESSAGES.renterUpdated)).toBeInTheDocument()
      const { id, name, crp, phone, email } = renter({ phone: '11912349999' })
      expect(updateRenter).toHaveBeenCalledWith(id, { name, crp, phone, email })
    })

    it('AC-20 · says what is wrong under each field, and keeps what was typed', async () => {
      // Arrange
      const { user } = renderApp('/clinic/renters/new')
      await drawer('Novo locatário')
      fill('CRP', '6')
      fill('Telefone', '119')
      fill('E-mail', 'lucas')

      // Act
      await save(user)

      // Assert
      expect(screen.getByLabelText('Nome completo')).toHaveAccessibleDescription(CLINIC_MESSAGES.renterName)
      expect(screen.getByLabelText('CRP')).toHaveAccessibleDescription(CLINIC_MESSAGES.crp)
      expect(screen.getByLabelText('Telefone')).toHaveAccessibleDescription('Informe um telefone com DDD.')
      expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription('Informe um e-mail válido.')
      expect(screen.getByLabelText('CRP')).toHaveValue('6')
    })
  })

  describe('menu, failure and access', () => {
    it('AC-21 · who also sees patients has the parts as tabs', async () => {
      // Arrange
      vi.mocked(authApi.refresh).mockResolvedValue(signedIn(true, true))
      const { user } = renderApp('/clinic')
      const tabs = await screen.findByRole('navigation', { name: 'Partes da clínica' })

      // Act
      await user.click(within(tabs).getByRole('link', { name: 'Locatários' }))

      // Assert
      expect(location()).toHaveTextContent('/clinic/renters')
      expect(within(tabs).getByRole('link', { name: 'Locatários' })).toHaveAttribute('aria-current', 'page')
      expect(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('link', { name: 'Clínica' })).toHaveAttribute('aria-current', 'page')
    })

    it.each([
      ['/clinic/rooms', 'Salas'],
      ['/clinic/place', 'Salas'],
      ['/clinic/renters', 'Locatários'],
    ])('AC-21 · who only sublets has %s under "%s" in the menu, without tabs', async (path, marked) => {
      // Act
      renderApp(path)

      // Assert
      const menu = await screen.findByRole('navigation', { name: 'Menu' })
      expect(within(menu).getByRole('link', { current: 'page' })).toHaveTextContent(marked)
      expect(screen.queryByRole('navigation', { name: 'Partes da clínica' })).not.toBeInTheDocument()
    })

    it.each([
      ['Clínica', true],
      ['Locatários', false],
    ])('AC-21 · on the phone "%s" is in "Mais"', async (name, seesPatients) => {
      // Arrange
      vi.unstubAllGlobals()
      vi.mocked(authApi.refresh).mockResolvedValue(signedIn(seesPatients, true))

      // Act
      renderApp('/more')

      // Assert
      expect(await screen.findByRole('link', { name })).toBeInTheDocument()
    })

    it.each([
      ['/clinic/rooms', () => vi.mocked(clinicApi.rooms), CLINIC_MESSAGES.noRooms],
      ['/clinic/renters', () => vi.mocked(clinicApi.renters), CLINIC_MESSAGES.noRenters],
      ['/clinic/place', () => vi.mocked(clinicApi.place), 'Salvar e cadastrar sala'],
    ] as const)('AC-23 · %s says it did not load', async (path, read, empty) => {
      // Arrange
      read().mockRejectedValue(OFFLINE)

      // Act
      renderApp(path)

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
      expect(screen.queryByText(empty)).not.toBeInTheDocument()
    })

    it.each([
      ['/clinic/rooms/other/edit', CLINIC_MESSAGES.roomNotFound],
      ['/clinic/renters/other/edit', CLINIC_MESSAGES.renterNotFound],
    ])('AC-24 · %s says it was not found', async (path, message) => {
      // Act
      renderApp(path)

      // Assert
      expect(await screen.findByText(message)).toBeInTheDocument()
    })

    it.each(['/clinic', '/clinic/place', '/clinic/rooms/new'])('AC-25 · who does not sublet leaves %s for the first page', async (path) => {
      // Arrange
      vi.mocked(authApi.refresh).mockResolvedValue(signedIn(true, false))

      // Act
      renderApp(path)

      // Assert
      await waitFor(() => expect(location()).toHaveTextContent('/home'))
      expect(clinicApi.rooms).not.toHaveBeenCalled()
    })
  })
})
