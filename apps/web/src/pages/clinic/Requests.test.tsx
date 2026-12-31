import { CLINIC_MESSAGES, firstDateOf, formatDateBr, RENTAL_MESSAGES, ROOM_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { ReceivedRequest, RentalTaken, Renter, SessionResponse } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, homeApi, session } from '@/lib/api'
import { clinicApi } from '@/lib/clinic-api'
import { rentalApi } from '@/lib/rental-api'
import { roomsApi } from '@/lib/rooms-api'
import { NOTHING } from '@/pages/home/fixtures'
import { received, requests } from '@/pages/rooms/fixtures'
import { OFFLINE } from '@/pages/schedule/test-support'
import { renderApp } from '@/test/render-app'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { clinicHome, rental, renter, room } from './fixtures'

const SIGNED_IN: SessionResponse = {
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: {
    id: 'u1',
    name: 'Rita Moraes',
    email: 'rita@exemplo.com',
    platformAdmin: false,
    account: { id: 'a1', name: 'Espaço Ipê', features: { seesPatients: false, subletsRooms: true } },
  },
}
const refusal = (message: string, extra: object = {}) => new ApiRequestError(409, message, { message, ...extra })
const TAKEN: RentalTaken['taken'] = {
  roomName: 'Sala 1',
  dates: 1,
  of: 1,
  clashes: [{ renterName: 'Caio Prates', start: '2027-01-07T11:00:00.000Z', end: '2027-01-07T15:00:00.000Z' }],
  more: 0,
  free: { id: 'r2', name: 'Sala 2' },
}

const location = () => screen.getByTestId('location')
const value = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value
const fill = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } })
const press = (user: UserEvent, name: string) => user.click(screen.getByRole('button', { name }))
const cells = (row: HTMLElement) => [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')].map((cell) => cell.textContent)

async function openRequest(changes: Partial<ReceivedRequest> = {}) {
  vi.mocked(roomsApi.requests).mockResolvedValue(requests(received(changes)))
  const view = renderApp('/clinic/requests')
  await view.user.click(await screen.findByRole('link', { name: 'Aceitar o pedido de Marcos Vidal' }))
  await screen.findByRole('dialog', { name: 'Aceitar pedido' })
  await screen.findByLabelText('Começa em')
  return view
}

async function openRenter(changes: Partial<Renter> = {}) {
  vi.mocked(clinicApi.renters).mockResolvedValue({ renters: [renter(changes)] })
  const view = renderApp('/clinic/renters/l1/edit')
  await screen.findByLabelText('Nome completo')
  return view
}

// SPEC-035 · Who sublets answers the requests and invites the renters; it is Wednesday, 30/12/2026, 11:00 in Brasília
describe('the requests received', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T14:00:00Z') })
    wideScreen()
    vi.spyOn(authApi, 'refresh').mockResolvedValue(SIGNED_IN)
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    vi.spyOn(clinicApi, 'rooms').mockResolvedValue({ hasPlace: true, rooms: [room(), room({ id: 'r2', name: 'Sala 2', shiftPrice: null })] })
    vi.spyOn(clinicApi, 'renters').mockResolvedValue({ renters: [renter()] })
    vi.spyOn(rentalApi, 'home').mockResolvedValue(clinicHome({ newRequests: 2 }))
    vi.spyOn(roomsApi, 'requests').mockResolvedValue(requests(received()))
    vi.spyOn(roomsApi, 'accept').mockResolvedValue({ rentals: [rental({ roomName: 'Sala 1', renterName: 'Marcos Vidal' })] })
    vi.spyOn(roomsApi, 'decline').mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    session.clear()
  })

  describe('the list', () => {
    it('AC-18 · shows who asks and for what, with "Aceitar" only in the new ones', async () => {
      // Arrange
      vi.mocked(roomsApi.requests).mockResolvedValue(
        requests(received(), received({ id: 'p2', name: 'Lia Rocha', weekday: null, shift: 'evening', startsOn: '2027-01-08', status: 'accepted' }), received({ id: 'p3', name: 'Caio Prates', status: 'declined' })),
      )

      // Act
      renderApp('/clinic/requests')

      // Assert
      const rows = within(await screen.findByRole('table', { name: 'Pedidos' })).getAllByRole('row').slice(1)
      expect(cells(rows[0])).toEqual(['Marcos Vidal', '06/789012', 'Sala 1', 'Toda quinta de manhã, desde 07/01/2027', '29/12/2026', 'Novo', 'Aceitar'])
      expect(cells(rows[1]).slice(3)).toEqual(['Sexta, 08/01/2027, à noite', '29/12/2026', 'Aceito', ''])
      expect(cells(rows[2]).slice(5)).toEqual(['Recusado', ''])
      expect(screen.getByRole('heading', { name: 'Pedidos', level: 1 })).toBeInTheDocument()
      expect(screen.getByText('Psicólogos que querem alugar uma sala sua.')).toBeInTheDocument()
    })

    it('AC-18 · says there is none yet', async () => {
      // Arrange
      vi.mocked(roomsApi.requests).mockResolvedValue(requests())

      // Act
      renderApp('/clinic/requests')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.noRequests)).toBeInTheDocument()
    })

    it('AC-40 · a failure is not read as no request', async () => {
      // Arrange
      vi.mocked(roomsApi.requests).mockRejectedValue(OFFLINE)

      // Act
      renderApp('/clinic/requests')

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
      expect(screen.queryByText(ROOM_MESSAGES.noRequests)).not.toBeInTheDocument()
    })

    it('AC-25 · the first page counts the new ones and opens them', async () => {
      // Arrange
      const { user } = renderApp('/home')

      // Act
      await user.click(await screen.findByRole('link', { name: 'Pedidos novos: 2' }))

      // Assert
      expect(location()).toHaveTextContent('/clinic/requests')
    })
  })

  describe('the answer', () => {
    it('AC-19 · comes filled in with what was asked for', async () => {
      // Act
      await openRequest()

      // Assert
      const drawer = within(screen.getByRole('dialog', { name: 'Aceitar pedido' }))
      expect(drawer.getByRole('heading', { name: 'Marcos Vidal' })).toBeInTheDocument()
      for (const text of ['CRP 06/789012. (11) 91234-1106', 'Gostaria de conhecer a sala.', 'Marcos entra na sua lista de locatários e passa a ver as próprias locações.'])
        expect(drawer.getByText(text)).toBeInTheDocument()
      expect(drawer.getByRole('combobox', { name: 'Sala' })).toHaveTextContent('Sala 1')
      expect(drawer.getByRole('combobox', { name: 'Cobrança' })).toHaveTextContent('Por turno')
      expect(drawer.getByRole('combobox', { name: 'Turno' })).toHaveTextContent('Manhã, das 08:00 às 12:00')
      expect([value('Começa em'), value('Valor')]).toEqual(['07/01/2027', '150,00'])
      expect(drawer.getByRole('checkbox', { name: 'Repetir toda quinta' })).toBeChecked()
    })

    it('AC-19 · a room without a price by the shift asks for the amount', async () => {
      // Arrange
      const { user } = await openRequest({ roomId: 'r2', roomName: 'Sala 2', weekday: null })

      // Act
      await press(user, 'Aceitar e locar')

      // Assert
      expect(screen.getByLabelText('Valor')).toHaveAccessibleDescription(RENTAL_MESSAGES.amount)
      expect(roomsApi.accept).not.toHaveBeenCalled()
    })

    it('AC-19 · asks until when it repeats', async () => {
      // Arrange
      const { user } = await openRequest()

      // Act
      await press(user, 'Aceitar e locar')

      // Assert
      expect(screen.getByLabelText('Repetir até')).toHaveAccessibleDescription(RENTAL_MESSAGES.until)
      expect(roomsApi.accept).not.toHaveBeenCalled()
    })

    it('AC-20 · accepted, books it and goes back to the requests', async () => {
      // Arrange
      const { user } = await openRequest()
      fill('Repetir até', '28/01/2027')

      // Act
      await press(user, 'Aceitar e locar')

      // Assert
      expect(await findToast('Sala 1 locada para Marcos Vidal.')).toBeInTheDocument()
      expect(roomsApi.accept).toHaveBeenCalledWith('p1', { roomId: 'r1', charge: 'shift', shift: 'morning', date: '2027-01-07', amount: '150.00', repeatUntil: '2027-01-28' })
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(location()).toHaveTextContent('/clinic/requests')
    })

    it('AC-21 · with the room taken, offers the one that is free', async () => {
      // Arrange
      vi.mocked(roomsApi.accept).mockRejectedValue(refusal('A Sala 1 está ocupada', { taken: TAKEN }))
      const { user } = await openRequest({ weekday: null })
      await press(user, 'Aceitar e locar')
      await screen.findByText('A Sala 1 está ocupada')

      // Act
      await press(user, 'Usar a Sala 2')

      // Assert
      expect(screen.getByRole('combobox', { name: 'Sala' })).toHaveTextContent('Sala 2')
    })

    it('AC-19 · opens at who is asking, and names the room asked for', async () => {
      // Act
      await openRequest()

      // Assert
      expect(screen.getByRole('heading', { name: 'Marcos Vidal' })).toHaveFocus()
      expect(screen.getByText('Sala 1. Toda quinta de manhã, desde 07/01/2027.')).toBeInTheDocument()
    })

    it('AC-19 · a room out of use since then is said, and another one is chosen', async () => {
      // Act
      await openRequest({ roomId: 'r9', roomName: 'Sala 9' })

      // Assert
      expect(screen.getByText(ROOM_MESSAGES.roomOutOfUse('Sala 9'))).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Sala' })).not.toHaveTextContent('Sala 9')
    })

    it('AC-19 · without a room in use, it can only be read and refused', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [] })

      // Act
      renderApp('/clinic/requests/p1')

      // Assert
      expect(await screen.findByRole('button', { name: 'Recusar pedido' })).toBeEnabled()
      expect(screen.queryByRole('button', { name: 'Aceitar e locar' })).not.toBeInTheDocument()
    })

    it('AC-19 · a weekly one answered late starts at the next such day', async () => {
      // Act
      await openRequest({ startsOn: '2026-12-03' })

      // Assert
      expect(value('Começa em')).toBe(formatDateBr(firstDateOf({ weekday: 4, startsOn: todayInSaoPaulo() })))
    })

    it('AC-19 · a single day that has passed is said', async () => {
      // Act
      await openRequest({ weekday: null, startsOn: '2026-12-03' })

      // Assert
      expect(screen.getByRole('textbox', { name: 'Começa em' })).toHaveAccessibleDescription(ROOM_MESSAGES.past)
    })

    it('AC-40 · pushed to another page of the list by a newer one, keeps what was typed', async () => {
      // Arrange
      const { user } = await openRequest({ weekday: null })
      fill('Valor', '120,00')
      vi.mocked(roomsApi.accept).mockRejectedValue(refusal('A Sala 1 está ocupada', { taken: TAKEN }))
      vi.mocked(roomsApi.requests).mockResolvedValue(requests(received({ id: 'p2', name: 'Ana Souza' })))

      // Act
      await press(user, 'Aceitar e locar')

      // Assert
      expect(await screen.findByText('A Sala 1 está ocupada')).toBeInTheDocument()
      expect(await screen.findByText('Ana Souza')).toBeInTheDocument()
      expect(value('Valor')).toBe('120,00')
    })

    it('AC-22 · who is already in the list is told apart', async () => {
      // Act
      await openRequest({ known: 'record' })

      // Assert
      expect(screen.getByText('Marcos já está na sua lista e passa a ver também as locações anteriores.')).toBeInTheDocument()
    })

    it('AC-22 · a CRP linked to another account refuses it', async () => {
      // Arrange
      vi.mocked(roomsApi.accept).mockRejectedValue(refusal(ROOM_MESSAGES.crpOfAnother))
      const { user } = await openRequest({ weekday: null })

      // Act
      await press(user, 'Aceitar e locar')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.crpOfAnother)).toBeInTheDocument()
    })

    it('AC-23 · refused, after a question', async () => {
      // Arrange
      const { user } = await openRequest()
      await press(user, 'Recusar pedido')
      const question = await screen.findByRole('alertdialog', { name: 'Recusar o pedido de Marcos Vidal?' })

      // Act
      await user.click(within(question).getByRole('button', { name: 'Recusar pedido' }))

      // Assert
      expect(await findToast(ROOM_MESSAGES.declined)).toBeInTheDocument()
      expect(roomsApi.decline).toHaveBeenCalledWith('p1')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('AC-24 · one answered in another tab says so', async () => {
      // Arrange
      const { user } = await openRequest({ weekday: null })
      vi.mocked(roomsApi.accept).mockRejectedValue(refusal(ROOM_MESSAGES.alreadyAnswered))
      vi.mocked(roomsApi.requests).mockResolvedValue(requests(received({ status: 'declined' })))

      // Act
      await press(user, 'Aceitar e locar')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.alreadyAnswered)).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Aceitar e locar' })).not.toBeInTheDocument())
    })

    it('AC-37 · one that does not exist is not found', async () => {
      // Act
      renderApp('/clinic/requests/p9')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.requestNotFound)).toBeInTheDocument()
    })
  })

  describe('the invitation', () => {
    it.each([
      ['record', 'Só registro'],
      ['invited', 'Convite enviado'],
      ['linked', 'Vê as próprias locações'],
    ] as const)('AC-27 · the list says the access of who is %s', async (access, text) => {
      // Arrange
      vi.mocked(clinicApi.renters).mockResolvedValue({ renters: [renter({ access })] })

      // Act
      renderApp('/clinic/renters')

      // Assert
      expect(cells(await screen.findByRole('row', { name: /Bianca Torres/ }))[3]).toBe(text)
    })

    it('AC-26 · says what it changes, and asks for the e-mail', async () => {
      // Arrange
      const { user } = await openRenter({ email: null })
      await user.click(screen.getByRole('checkbox', { name: 'Convidar para ver as próprias locações' }))

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription(CLINIC_MESSAGES.inviteEmail)
      expect(screen.getByRole('region', { name: 'O que muda com o convite' })).toHaveTextContent('Sem o convite, fica só o registro aqui.')
    })

    it('AC-27 · saved with it, says it was sent', async () => {
      // Arrange
      const updateRenter = vi.spyOn(clinicApi, 'updateRenter').mockResolvedValue(renter({ access: 'invited' }))
      const { user } = await openRenter()
      await user.click(screen.getByRole('checkbox', { name: 'Convidar para ver as próprias locações' }))

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast(`${CLINIC_MESSAGES.renterUpdated} ${CLINIC_MESSAGES.inviteSent}`)).toBeInTheDocument()
      expect(updateRenter).toHaveBeenCalledWith('l1', expect.objectContaining({ invite: true }))
    })

    it('AC-27 · can be sent again', async () => {
      // Arrange
      const updateRenter = vi.spyOn(clinicApi, 'updateRenter').mockResolvedValue(renter({ access: 'invited' }))
      const { user } = await openRenter({ access: 'invited' })

      // Act
      await press(user, 'Enviar de novo')

      // Assert
      expect(await findToast(CLINIC_MESSAGES.inviteSent)).toBeInTheDocument()
      expect(updateRenter).toHaveBeenCalledWith('l1', expect.objectContaining({ invite: true, resend: true }))
    })

    it('AC-27 · another correction of who was invited sends nothing', async () => {
      // Arrange
      const updateRenter = vi.spyOn(clinicApi, 'updateRenter').mockResolvedValue(renter({ access: 'invited' }))
      const { user } = await openRenter({ access: 'invited' })

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast(CLINIC_MESSAGES.renterUpdated)).toBeInTheDocument()
      expect(updateRenter.mock.calls[0][1]).not.toHaveProperty('resend')
    })

    it('AC-27 · a link that is no longer valid says so', async () => {
      // Act
      await openRenter({ access: 'invited', inviteUntil: '2026-12-10T15:00:00.000Z' })

      // Assert
      expect(screen.getByRole('region', { name: 'Convite vencido' })).toHaveTextContent('O link venceu em 10/12/2026.')
      expect(screen.getByText('Convite vencido', { selector: 'td *' })).toBeInTheDocument()
    })

    it.each(['record', 'linked'] as const)('AC-31 · another correction of who is %s says nothing of the access', async (access) => {
      // Arrange
      const updateRenter = vi.spyOn(clinicApi, 'updateRenter').mockResolvedValue(renter({ access }))
      const { user } = await openRenter({ access, email: null })

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast(CLINIC_MESSAGES.renterUpdated)).toBeInTheDocument()
      expect(updateRenter.mock.calls[0][1]).not.toHaveProperty('invite')
    })

    it('AC-28 · with the e-mail failing, says that the renter was saved', async () => {
      // Arrange
      vi.spyOn(clinicApi, 'createRenter').mockResolvedValue({ ...renter(), inviteFailed: true })
      const { user } = renderApp('/clinic/renters/new')
      await screen.findByLabelText('Nome completo')
      fill('Nome completo', 'Bianca Torres')
      fill('E-mail', 'bianca@exemplo.com')
      await user.click(screen.getByRole('checkbox', { name: 'Convidar para ver as próprias locações' }))

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast(CLINIC_MESSAGES.inviteFailed)).toBeInTheDocument()
    })

    it('AC-31 · accepted, says since when', async () => {
      // Act
      await openRenter({ access: 'linked', linkedAt: '2026-11-12T15:00:00.000Z' })

      // Assert
      expect(screen.getByRole('region', { name: 'Convite aceito' })).toHaveTextContent('Bianca vê as próprias locações desde 12/11/2026.')
    })

    it('AC-31 · unmarked, takes the access away', async () => {
      // Arrange
      const updateRenter = vi.spyOn(clinicApi, 'updateRenter').mockResolvedValue(renter())
      const { user } = await openRenter({ access: 'linked', linkedAt: '2026-11-12T15:00:00.000Z' })
      await user.click(screen.getByRole('checkbox', { name: 'Convidar para ver as próprias locações' }))

      // Act
      await press(user, 'Salvar')

      // Assert
      await waitFor(() => expect(updateRenter).toHaveBeenCalledWith('l1', expect.objectContaining({ invite: false })))
    })
  })
})
