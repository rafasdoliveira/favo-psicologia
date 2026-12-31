import { AUTH_MESSAGES, RENTAL_MESSAGES } from '@favo/shared'
import type { Rental, RentalTaken, SessionResponse } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, homeApi, session } from '@/lib/api'
import { clinicApi } from '@/lib/clinic-api'
import { rentalApi } from '@/lib/rental-api'
import { NOTHING } from '@/pages/home/fixtures'
import { OFFLINE } from '@/pages/schedule/test-support'
import { renderApp } from '@/test/render-app'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { clinicHome, month, rental, renter, room } from './fixtures'

const signedIn = (seesPatients: boolean): SessionResponse => ({
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: {
    id: 'u1',
    name: 'Rita Moraes',
    email: 'rita@exemplo.com',
    platformAdmin: false,
    account: { id: 'a1', name: 'Espaço Ipê', features: { seesPatients, subletsRooms: true } },
  },
})
const ROOMS = [
  room({ hourlyPrice: '45.00', shiftPrice: '160.00' }),
  room({ id: 'r2', name: 'Sala 2', hourlyPrice: '40.00', shiftPrice: null }),
  room({ id: 'r3', name: 'Sala 3', seats: 10, hourlyPrice: '45.00', shiftPrice: null }),
]
const IRIS = renter({ id: 'l2', name: 'Íris Campos' })
const TAKEN: RentalTaken['taken'] = {
  roomName: 'Sala 2',
  dates: 1,
  of: 1,
  clashes: [{ renterName: 'Caio Prates', start: '2026-12-30T17:00:00.000Z', end: '2026-12-30T21:00:00.000Z' }],
  more: 0,
  free: { id: 'r3', name: 'Sala 3' },
}
const refusal = (message: string, extra: object = {}) => new ApiRequestError(409, message, { message, ...extra })

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const location = () => screen.getByTestId('location')
const drawer = (name: string) => screen.findByRole('dialog', { name })
const press = (user: UserEvent, name: string) => user.click(screen.getByRole('button', { name }))
const cells = (row: HTMLElement) => [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')].map((cell) => cell.textContent)
const value = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value

async function choose(user: UserEvent, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

/** "Locar sala" with Íris in "Sala 3", from 14:00 to 16:00 of 30/12/2026. */
async function fillRental(user: UserEvent) {
  await screen.findByRole('combobox', { name: 'Locatário' })
  await choose(user, 'Locatário', 'Íris Campos')
  await choose(user, 'Sala', 'Sala 3')
  fill('Início', '14:00')
  fill('Fim', '16:00')
}

async function openRental(changes: Partial<Rental> = {}) {
  vi.mocked(rentalApi.get).mockResolvedValue(rental(changes))
  const view = renderApp('/clinic/rentals/t1')
  await screen.findByRole('heading', { name: 'renterName' in changes ? (changes.renterName ?? 'Uso próprio') : 'Íris Campos' })
  return view
}

async function openChange(changes: Partial<Rental> = {}) {
  const view = await openRental(changes)
  await press(view.user, 'Mudar horário')
  await screen.findByLabelText('Início')
  return view
}

// SPEC-034 · The rentals, in the whole app; it is Wednesday, 30/12/2026, 11:00 in Brasília
describe('the rentals', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T14:00:00Z') })
    wideScreen()
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn(false))
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    vi.spyOn(clinicApi, 'rooms').mockResolvedValue({ hasPlace: true, rooms: ROOMS })
    vi.spyOn(clinicApi, 'renters').mockResolvedValue({ renters: [renter(), IRIS] })
    vi.spyOn(rentalApi, 'day').mockResolvedValue({ rentals: [rental()] })
    vi.spyOn(rentalApi, 'get').mockResolvedValue(rental())
    vi.spyOn(rentalApi, 'month').mockResolvedValue(month())
    vi.spyOn(rentalApi, 'home').mockResolvedValue(clinicHome())
    vi.spyOn(rentalApi, 'create').mockResolvedValue({ rentals: [rental()] })
    vi.spyOn(rentalApi, 'change').mockResolvedValue({ rental: rental(), changed: 1 })
    vi.spyOn(rentalApi, 'cancel').mockResolvedValue({ rental: rental({ status: 'cancelled' }), changed: 1 })
    vi.spyOn(rentalApi, 'pay').mockResolvedValue(rental({ paidOn: '2026-12-30' }))
    vi.spyOn(rentalApi, 'undoPayment').mockResolvedValue(rental())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    session.clear()
  })

  describe('the occupation', () => {
    it('AC-1 · shows a column for each room, with who has it', async () => {
      // Arrange
      vi.mocked(rentalApi.day).mockResolvedValue({
        rentals: [rental(), rental({ id: 't2', roomId: 'r1', renterName: 'Daniel Rocha', start: '2026-12-30T11:00:00.000Z', end: '2026-12-30T15:00:00.000Z', situation: 'due' })],
      })

      // Act
      renderApp('/clinic')

      // Assert
      expect(await screen.findByRole('heading', { name: 'Quarta, 30 de dezembro', level: 1 })).toBeInTheDocument()
      const first = await screen.findByRole('region', { name: 'Sala 1, até 3 pessoas' })
      expect(within(first).getByRole('link', { name: 'Daniel Rocha, 08:00 às 12:00, pendente' })).toBeInTheDocument()
      const group = screen.getByRole('region', { name: 'Sala 3, grupo, até 10' })
      expect(within(group).getByRole('link', { name: 'Íris Campos, 14:00 às 16:00' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Locar sala' })).toHaveAttribute('href', '/clinic/rentals/new?date=2026-12-30')
    })

    it('AC-1 · goes from 08:00 to 22:00', async () => {
      // Act
      renderApp('/clinic')

      // Assert
      const grid = await screen.findByRole('region', { name: 'Ocupação das salas' })
      const hours = within(grid).getAllByText(/^\d\d:00$/).map(({ textContent }) => textContent)
      expect([hours[0], hours[hours.length - 1]]).toEqual(['08:00', '22:00'])
    })

    it('AC-2 · another day is kept in the address', async () => {
      // Arrange
      const { user } = renderApp('/clinic')
      await screen.findByRole('region', { name: 'Ocupação das salas' })

      // Act
      await press(user, 'Próximo dia')

      // Assert
      expect(await screen.findByRole('heading', { name: 'Quinta, 31 de dezembro' })).toBeInTheDocument()
      expect(location()).toHaveTextContent('/clinic?date=2026-12-31')
      expect(rentalApi.day).toHaveBeenLastCalledWith('2026-12-31')
    })

    it('AC-2 · "Hoje" goes back to today', async () => {
      // Arrange
      const { user } = renderApp('/clinic?date=2026-12-20')
      await screen.findByRole('heading', { name: 'Domingo, 20 de dezembro' })

      // Act
      await press(user, 'Hoje')

      // Assert
      expect(await screen.findByRole('heading', { name: 'Quarta, 30 de dezembro' })).toBeInTheDocument()
    })

    it('AC-2 · a date that is not real opens today', async () => {
      // Act
      renderApp('/clinic?date=2026-02-30')

      // Assert
      expect(await screen.findByRole('heading', { name: 'Quarta, 30 de dezembro' })).toBeInTheDocument()
    })

    it('AC-3 · the hours stretch to show a rental whole', async () => {
      // Arrange
      vi.mocked(rentalApi.day).mockResolvedValue({
        rentals: [rental({ start: '2026-12-30T09:30:00.000Z', end: '2026-12-30T11:00:00.000Z' }), rental({ id: 't2', start: '2026-12-31T01:30:00.000Z', end: '2026-12-31T02:30:00.000Z' })],
      })

      // Act
      renderApp('/clinic')

      // Assert
      const grid = await screen.findByRole('region', { name: 'Ocupação das salas' })
      const hours = within(grid).getAllByText(/^\d\d:00$/).map(({ textContent }) => textContent)
      expect([hours[0], hours[hours.length - 1]]).toEqual(['06:00', '24:00'])
      expect(within(grid).getByRole('link', { name: 'Íris Campos, 22:30 às 23:30' })).toBeInTheDocument()
    })

    it('AC-4 · a room out of use is shown only while it has a rental', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room(), room({ id: 'r2', name: 'Sala 2', outOfUse: true }), room({ id: 'r3', name: 'Sala 3', outOfUse: true })] })

      // Act
      renderApp('/clinic')

      // Assert
      expect(await screen.findByRole('region', { name: 'Sala 3, até 3 pessoas' })).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Sala 2, até 3 pessoas' })).not.toBeInTheDocument()
    })

    it('AC-6 · without a room in use, leads to the rooms', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ outOfUse: true })] })
      vi.mocked(rentalApi.day).mockResolvedValue({ rentals: [] })

      // Act
      renderApp('/clinic')

      // Assert
      expect(await screen.findByText('Nenhuma sala em uso.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Ver salas' })).toHaveAttribute('href', '/clinic/rooms')
      expect(screen.queryByRole('link', { name: 'Locar sala' })).not.toBeInTheDocument()
    })

    it.each(['rooms', 'rentals'])('AC-34 · without the %s, no room is shown as free', async (missing) => {
      // Arrange
      if (missing === 'rooms') vi.mocked(clinicApi.rooms).mockRejectedValue(OFFLINE)
      else vi.mocked(rentalApi.day).mockRejectedValue(OFFLINE)

      // Act
      renderApp('/clinic')

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Ocupação das salas' })).not.toBeInTheDocument()
    })
  })

  describe('the occupation on the phone', () => {
    beforeEach(() => vi.unstubAllGlobals())

    it('AC-5 · shows one room, with what is taken and what is free', async () => {
      // Act
      renderApp('/clinic?room=r3')

      // Assert
      const times = await screen.findByRole('list', { name: 'Horários de Sala 3' })
      expect(within(times).getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
        'Livre08:00 às 14:00Locar',
        'Íris Campos14:00 às 16:00A realizar',
        'Livre16:00 às 22:00Locar',
      ])
      expect(screen.getByRole('heading', { name: 'Quarta, 30 de dezembro', level: 2 })).toBeInTheDocument()
    })

    it('AC-5 · another room is chosen in "Sala"', async () => {
      // Arrange
      const { user } = renderApp('/clinic')
      await screen.findByRole('list', { name: 'Horários de Sala 1' })

      // Act
      await choose(user, 'Sala', 'Sala 2, até 3 pessoas')

      // Assert
      expect(await screen.findByRole('list', { name: 'Horários de Sala 2' })).toBeInTheDocument()
      expect(location()).toHaveTextContent('/clinic?room=r2')
    })

    it('AC-5 · "Locar" opens the form with the room, the date and the time', async () => {
      // Arrange
      const { user } = renderApp('/clinic?room=r3')

      // Act
      await user.click(await screen.findByRole('link', { name: 'Locar, 16:00 às 22:00' }))

      // Assert
      await screen.findByLabelText('Início')
      expect(screen.getByRole('combobox', { name: 'Sala' })).toHaveTextContent('Sala 3')
      expect([value('Data'), value('Início'), value('Fim')]).toEqual(['30/12/2026', '16:00', '22:00'])
    })

    it('AC-5 · a room out of use is not offered', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ id: 'r3', name: 'Sala 3', outOfUse: true })] })

      // Act
      renderApp('/clinic')

      // Assert
      const times = await screen.findByRole('list', { name: 'Horários de Sala 3' })
      expect(within(times).getAllByRole('listitem')).toHaveLength(1)
    })
  })

  describe('rent', () => {
    it('AC-6 · without renters, offers own use and the way to register one', async () => {
      // Arrange
      vi.mocked(clinicApi.renters).mockResolvedValue({ renters: [] })
      const { user } = renderApp('/clinic/rentals/new')

      // Act
      await user.click(await screen.findByRole('combobox', { name: 'Locatário' }))

      // Assert
      expect(screen.getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Uso próprio'])
      expect(screen.getByRole('link', { name: 'Cadastrar locatário', hidden: true })).toHaveAttribute('href', '/clinic/renters/new')
    })

    it('AC-6 · without a room in use, the form gives place to the way to the rooms', async () => {
      // Arrange
      vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ outOfUse: true })] })

      // Act
      renderApp('/clinic/rentals/new')

      // Assert
      const form = await drawer('Locar sala')
      expect(await within(form).findByText('Nenhuma sala em uso.')).toBeInTheDocument()
      expect(within(form).getByRole('link', { name: 'Ver salas' })).toHaveAttribute('href', '/clinic/rooms')
    })

    it('AC-7 · saved for another day, shows that day in the occupation', async () => {
      // Arrange
      vi.mocked(rentalApi.create).mockResolvedValue({ rentals: [rental({ start: '2027-01-08T17:00:00.000Z', end: '2027-01-08T19:00:00.000Z' })] })
      const { user } = renderApp('/clinic')
      await user.click(await screen.findByRole('link', { name: 'Locar sala' }))
      await fillRental(user)

      // Act
      await press(user, 'Salvar')

      // Assert
      await waitFor(() => expect(location()).toHaveTextContent('/clinic?date=2027-01-08'))
    })

    it('AC-8 · of a series in a room without a price, says the total of what is typed', async () => {
      // Arrange
      const { user } = renderApp('/clinic/rentals/new?room=r2&date=2027-01-07')
      await screen.findByRole('combobox', { name: 'Locatário' })
      await choose(user, 'Cobrança', 'Por turno')
      await choose(user, 'Turno', 'Manhã, das 08:00 às 12:00')
      await user.click(screen.getByLabelText('Repetir toda semana'))
      fill('Repetir até', '28/01/2027')

      // Act
      fill('Valor', '100')

      // Assert
      expect(screen.getByText('4 locações, R$ 400,00')).toBeInTheDocument()
      expect(screen.getByText('R$ 100,00 cada uma.')).toBeInTheDocument()
      expect(screen.getByLabelText('Valor')).toHaveAccessibleDescription(/^De cada locação\./)
    })

    it('AC-7 · proposes the amount by the hour', async () => {
      // Arrange
      const { user } = renderApp('/clinic/rentals/new')

      // Act
      await fillRental(user)

      // Assert
      expect(screen.getByText('R$ 90,00')).toBeInTheDocument()
      expect(screen.getByText('2 horas a R$ 45,00. Você pode mudar o valor.')).toBeInTheDocument()
      expect(value('Valor')).toBe('90,00')
    })

    it('AC-7 · saves it and says so', async () => {
      // Arrange
      const { user } = renderApp('/clinic/rentals/new')
      await fillRental(user)

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast('Sala 3 locada para Íris Campos.')).toBeInTheDocument()
      expect(rentalApi.create).toHaveBeenCalledWith({ renterId: 'l2', roomId: 'r3', charge: 'hour', date: '2026-12-30', start: '14:00', end: '16:00', amount: '90.00', repeatUntil: null })
      expect(location()).toHaveTextContent('/clinic')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('AC-8 · proposes the total of a series by the shift', async () => {
      // Arrange
      const { user } = renderApp('/clinic/rentals/new?room=r1&date=2027-01-07')
      await screen.findByRole('combobox', { name: 'Locatário' })
      await choose(user, 'Cobrança', 'Por turno')
      await choose(user, 'Turno', 'Manhã, das 08:00 às 12:00')
      await user.click(screen.getByRole('checkbox', { name: 'Repetir toda semana' }))

      // Act
      fill('Repetir até', '28/01/2027')

      // Assert
      expect(screen.getByText('4 locações, R$ 640,00')).toBeInTheDocument()
      expect(screen.getByText('4 quintas a R$ 160,00 por turno. Você pode mudar o valor.')).toBeInTheDocument()
      expect(value('Valor')).toBe('160,00')
    })

    it('AC-8 · saves the series and says its dates', async () => {
      // Arrange
      vi.mocked(rentalApi.create).mockResolvedValue({ rentals: ['07', '14', '21', '28'].map((day) => rental({ start: `2027-01-${day}T11:00:00.000Z`, end: `2027-01-${day}T15:00:00.000Z` })) })
      const { user } = renderApp('/clinic/rentals/new?room=r1&date=2027-01-07')
      await screen.findByRole('combobox', { name: 'Locatário' })
      await choose(user, 'Locatário', 'Íris Campos')
      await choose(user, 'Cobrança', 'Por turno')
      await choose(user, 'Turno', 'Manhã, das 08:00 às 12:00')
      await user.click(screen.getByRole('checkbox', { name: 'Repetir toda semana' }))
      fill('Repetir até', '28/01/2027')

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast('4 locações marcadas, de 07/01 a 28/01/2027.')).toBeInTheDocument()
      expect(rentalApi.create).toHaveBeenCalledWith({ renterId: 'l2', roomId: 'r1', charge: 'shift', date: '2027-01-07', shift: 'morning', amount: '160.00', repeatUntil: '2027-01-28' })
    })

    it('AC-9 · the amount follows the time until it is typed by hand', async () => {
      // Arrange
      const { user } = renderApp('/clinic/rentals/new')
      await fillRental(user)

      // Act
      fill('Fim', '17:00')

      // Assert
      expect(value('Valor')).toBe('135,00')
    })

    it('AC-9 · an amount typed by hand stays when the room changes', async () => {
      // Arrange
      const { user } = renderApp('/clinic/rentals/new')
      await fillRental(user)
      fill('Valor', '70,00')

      // Act
      await choose(user, 'Sala', 'Sala 2')

      // Assert
      expect(value('Valor')).toBe('70,00')
      expect(screen.getByText('Pelo valor da sala, seriam R$ 80,00.')).toBeInTheDocument()
    })

    it('AC-10 · own use asks for no amount', async () => {
      // Arrange
      vi.mocked(rentalApi.create).mockResolvedValue({ rentals: [rental({ renterName: null, amount: null })] })
      const { user } = renderApp('/clinic/rentals/new')
      await fillRental(user)
      await choose(user, 'Locatário', 'Uso próprio')
      const hadAmount = screen.queryByLabelText('Valor')

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast('Horário reservado para uso próprio.')).toBeInTheDocument()
      expect(hadAmount).not.toBeInTheDocument()
      expect(rentalApi.create).toHaveBeenCalledWith(expect.objectContaining({ renterId: 'own', amount: null }))
    })

    it('AC-11 · says what is wrong under each field and sends nothing', async () => {
      // Arrange
      const { user } = renderApp('/clinic/rentals/new')
      await screen.findByRole('combobox', { name: 'Locatário' })
      await user.click(screen.getByRole('checkbox', { name: 'Repetir toda semana' }))

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(screen.getByRole('combobox', { name: 'Locatário' })).toHaveAccessibleDescription('Escolha o locatário.')
      expect(screen.getByRole('combobox', { name: 'Sala' })).toHaveAccessibleDescription('Escolha uma sala em uso.')
      expect(screen.getByLabelText('Início')).toHaveAccessibleDescription('Informe um horário válido.')
      expect(screen.getByLabelText('Repetir até')).toHaveAccessibleDescription('Informe uma data final até um ano depois da primeira.')
      expect(screen.getByLabelText('Valor')).toHaveAccessibleDescription('Informe um valor de R$ 0,00 a R$ 99.999,99.')
      expect(rentalApi.create).not.toHaveBeenCalled()
    })

    it('AC-34 · a failure keeps what was typed', async () => {
      // Arrange
      vi.mocked(rentalApi.create).mockRejectedValue(OFFLINE)
      const { user } = renderApp('/clinic/rentals/new')
      await fillRental(user)

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(value('Início')).toBe('14:00')
    })
  })

  describe('a room already taken', () => {
    async function refused(taken: Partial<RentalTaken['taken']>) {
      vi.mocked(rentalApi.create).mockRejectedValueOnce(refusal('A Sala 2 está ocupada', { taken: { ...TAKEN, ...taken } }))
      const { user } = renderApp('/clinic/rentals/new')
      await fillRental(user)
      await choose(user, 'Sala', 'Sala 2')
      await press(user, 'Salvar')
      return { user, alert: await screen.findByRole('alert') }
    }

    it('AC-12 · says who has it, and offers the room that is free', async () => {
      // Act
      const { alert } = await refused({})

      // Assert
      expect(alert).toHaveTextContent('A Sala 2 está ocupadaCaio Prates, das 14:00 às 18:00. A Sala 3 está livre nesse horário.')
      expect(within(alert).getByRole('button')).toHaveTextContent('Usar a Sala 3')
    })

    it('AC-12 · "Usar a Sala 3" changes the room and keeps the rest', async () => {
      // Arrange
      const { user } = await refused({})

      // Act
      await press(user, 'Usar a Sala 3')

      // Assert
      expect(screen.getByRole('combobox', { name: 'Sala' })).toHaveTextContent('Sala 3')
      expect([value('Início'), value('Fim'), value('Valor')]).toEqual(['14:00', '16:00', '90,00'])
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus()
    })

    it('AC-12 · Enter in "Valor" saves again and does not press "Usar a Sala 3"', async () => {
      // Arrange
      const { user } = await refused({})
      // Stored, it would close the drawer
      vi.mocked(rentalApi.create).mockReturnValue(new Promise(() => {}))

      // Act
      await user.type(screen.getByLabelText('Valor'), '{Enter}')

      // Assert
      await waitFor(() => expect(rentalApi.create).toHaveBeenCalledTimes(2))
      expect(screen.getByRole('combobox', { name: 'Sala' })).toHaveTextContent('Sala 2')
    })

    it('AC-12 · says that the room was changed', async () => {
      // Arrange
      const { user } = await refused({})

      // Act
      await press(user, 'Usar a Sala 3')

      // Assert
      expect(screen.getByText('Sala trocada para Sala 3.')).toBeInTheDocument()
    })

    it('AC-13 · without another room free, offers none', async () => {
      // Act
      const { alert } = await refused({ free: null })

      // Assert
      expect(alert).toHaveTextContent('Nenhuma outra sala está livre nesse horário.')
      expect(within(alert).queryByRole('button')).not.toBeInTheDocument()
    })

    it('AC-14 · of a series, lists each date', async () => {
      // Act
      const { alert } = await refused({ dates: 2, of: 4, clashes: [TAKEN.clashes[0], { renterName: null, start: '2027-01-06T17:00:00.000Z', end: '2027-01-06T18:00:00.000Z' }] })

      // Assert
      expect(alert).toHaveTextContent('A Sala 2 está ocupada em 2 das 4 datas')
      expect(within(alert).getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual(['30/12/2026: Caio Prates, das 14:00 às 18:00', '06/01/2027: Uso próprio, das 14:00 às 15:00'])
    })
  })

  describe('one rental', () => {
    it('AC-17 · opens over the occupation, with what it is', async () => {
      // Arrange
      const { user } = renderApp('/clinic')

      // Act
      await user.click(await screen.findByRole('link', { name: 'Íris Campos, 14:00 às 16:00' }))

      // Assert
      const details = await drawer('Locação')
      expect(await within(details).findByRole('heading', { name: 'Íris Campos' })).toBeInTheDocument()
      expect(within(details).getAllByRole('definition').map(({ textContent }) => textContent)).toEqual(['Sala 3', '30/12/2026, das 14:00 às 16:00', 'R$ 90,00', 'Ainda não recebido'])
      expect(details).toHaveTextContent('Você vê só a locação. Os pacientes de Íris não aparecem para a clínica.')
    })

    it('AC-35 · one that does not exist is said so', async () => {
      // Arrange
      vi.mocked(rentalApi.get).mockRejectedValue(new ApiRequestError(404, RENTAL_MESSAGES.notFound, { message: RENTAL_MESSAGES.notFound }))

      // Act
      renderApp('/clinic/rentals/t9')

      // Assert
      expect(await screen.findByText('Locação não encontrada.')).toBeInTheDocument()
    })

    it('AC-34 · a failure to load it offers to try again', async () => {
      // Arrange
      vi.mocked(rentalApi.get).mockRejectedValue(OFFLINE)

      // Act
      renderApp('/clinic/rentals/t1')

      // Assert
      expect(await within(await drawer('Locação')).findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    })

    it('AC-21 · asks before it cancels', async () => {
      // Arrange
      const { user } = await openRental()

      // Act
      await press(user, 'Cancelar locação')

      // Assert
      const question = screen.getByRole('alertdialog', { name: 'Cancelar a locação de Íris Campos?' })
      expect(question).toHaveAccessibleDescription('Sala 3, 30/12/2026, das 14:00 às 16:00. O horário volta a ficar livre.')
      expect(within(question).getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Cancelar locação', 'Voltar'])
    })

    it.each([
      ['a paid one', { paidOn: '2026-12-30' }, 'O pagamento deixa de contar em Recebimentos.'],
      ['a series', { seriesId: 's1' }, 'As canceladas que já foram pagas deixam de contar em Recebimentos.'],
    ])('AC-21 · of %s, says what happens to the money', async (_, changes, text) => {
      // Arrange
      const { user } = await openRental(changes)

      // Act
      await press(user, 'Cancelar locação')

      // Assert
      expect(await screen.findByRole('alertdialog')).toHaveTextContent(text)
    })

    it('AC-21 · cancelled, says so and goes back to the occupation', async () => {
      // Arrange
      const { user } = await openRental()
      await press(user, 'Cancelar locação')

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar locação' }))

      // Assert
      expect(await findToast('Locação cancelada.')).toBeInTheDocument()
      expect(rentalApi.cancel).toHaveBeenCalledWith('t1', 'this')
      expect(location()).toHaveTextContent('/clinic')
    })

    it('AC-20 · of a series, cancels this and the following ones', async () => {
      // Arrange
      vi.mocked(rentalApi.cancel).mockResolvedValue({ rental: rental(), changed: 3 })
      const { user } = await openRental({ seriesId: 's1' })
      await press(user, 'Cancelar locação')

      // Act
      await press(user, 'Esta e as seguintes')

      // Assert
      expect(await findToast('3 locações canceladas.')).toBeInTheDocument()
      expect(rentalApi.cancel).toHaveBeenCalledWith('t1', 'following')
    })

    it('AC-22 · a cancelled one has nothing to do', async () => {
      // Act
      await openRental({ status: 'cancelled' })

      // Assert
      expect(screen.getByText('Cancelada')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Mudar horário' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Marcar como pago' })).not.toBeInTheDocument()
    })

    it('AC-22 · the refusal of one cancelled elsewhere is shown', async () => {
      // Arrange
      vi.mocked(rentalApi.pay).mockRejectedValue(refusal(RENTAL_MESSAGES.alreadyCancelled))
      const { user } = await openRental()

      // Act
      await press(user, 'Marcar como pago')

      // Assert
      expect(await screen.findByText('Esta locação foi cancelada e não pode ser alterada.')).toBeInTheDocument()
    })
  })

  describe('change', () => {
    it('AC-18 · the same length keeps the amount', async () => {
      // Arrange
      await openChange()
      fill('Início', '16:00')

      // Act
      fill('Fim', '18:00')

      // Assert
      expect(screen.getByText('O valor não muda: continuam 2 horas.')).toBeInTheDocument()
      expect(screen.queryByLabelText('Valor')).not.toBeInTheDocument()
    })

    it('AC-18 · saves the new time and says so', async () => {
      // Arrange
      vi.mocked(rentalApi.change).mockResolvedValue({ rental: rental({ start: '2026-12-30T19:00:00.000Z', end: '2026-12-30T21:00:00.000Z' }), changed: 1 })
      const { user } = await openChange()
      fill('Início', '16:00')
      fill('Fim', '18:00')

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast('Locação de Íris Campos mudada para as 16:00.')).toBeInTheDocument()
      expect(rentalApi.change).toHaveBeenCalledWith('t1', { roomId: 'r3', charge: 'hour', date: '2026-12-30', start: '16:00', end: '18:00', amount: '90.00', scope: 'this', revision: 1 })
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it.each([
      ['another length', async () => fill('Fim', '17:00'), '135,00'],
      ['a room with another price', (user: UserEvent) => choose(user, 'Sala', 'Sala 2'), '80,00'],
    ])('AC-19 · %s proposes another amount', async (_, act, expected) => {
      // Arrange
      const { user } = await openChange()

      // Act
      await act(user)

      // Assert
      expect(value('Valor')).toBe(expected)
      expect(screen.queryByRole('combobox', { name: 'Locatário' })).not.toBeInTheDocument()
    })

    it('AC-19 · by the shift in a room without that price, asks for the amount', async () => {
      // Arrange
      const { user } = await openChange()
      await choose(user, 'Cobrança', 'Por turno')
      await choose(user, 'Turno', 'Tarde, das 14:00 às 18:00')

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(screen.getByLabelText('Valor')).toHaveAccessibleDescription('Informe um valor de R$ 0,00 a R$ 99.999,99.')
      expect(rentalApi.change).not.toHaveBeenCalled()
    })

    it('AC-18 · to another day, says which and shows it', async () => {
      // Arrange
      vi.mocked(rentalApi.change).mockResolvedValue({ rental: rental({ start: '2026-12-31T17:00:00.000Z', end: '2026-12-31T19:00:00.000Z' }), changed: 1 })
      const { user } = await openChange()
      fill('Data', '31/12/2026')

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await findToast('Locação de Íris Campos mudada para 31/12, às 14:00.')).toBeInTheDocument()
      await waitFor(() => expect(location()).toHaveTextContent('/clinic?date=2026-12-31'))
    })

    it('AC-20 · of a series, asks which ones', async () => {
      // Arrange
      const { user } = await openChange({ seriesId: 's1' })

      // Act
      await press(user, 'Salvar')

      // Assert
      const question = screen.getByRole('alertdialog', { name: 'Mudar horário' })
      expect(within(question).getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Somente esta', 'Esta e as seguintes', 'Voltar'])
      expect(rentalApi.change).not.toHaveBeenCalled()
    })

    it('AC-20 · changes this and the following ones', async () => {
      // Arrange
      vi.mocked(rentalApi.change).mockResolvedValue({ rental: rental({ seriesId: 's1' }), changed: 3 })
      const { user } = await openChange({ seriesId: 's1' })
      await press(user, 'Salvar')

      // Act
      await press(user, 'Esta e as seguintes')

      // Assert
      expect(await findToast('3 locações atualizadas.')).toBeInTheDocument()
      expect(rentalApi.change).toHaveBeenCalledWith('t1', expect.objectContaining({ scope: 'following' }))
    })

    it('AC-23 · an outdated form keeps what was typed and shows how it is now', async () => {
      // Arrange
      vi.mocked(rentalApi.change).mockImplementation(() => {
        vi.mocked(rentalApi.get).mockResolvedValue(rental({ revision: 2, roomName: 'Sala 1' }))
        return Promise.reject(refusal(RENTAL_MESSAGES.outdated))
      })
      const { user } = await openChange()
      fill('Início', '15:00')
      fill('Fim', '17:00')

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await screen.findByText(RENTAL_MESSAGES.outdated)).toBeInTheDocument()
      expect(await screen.findByRole('region', { name: 'Dados atuais da locação' })).toHaveTextContent('Sala 1, 30/12/2026, das 14:00 às 16:00. R$ 90,00.')
      expect(value('Início')).toBe('15:00')
    })

    it('AC-23 · saved again, with the current data on the screen, it goes', async () => {
      // Arrange
      vi.mocked(rentalApi.change).mockImplementationOnce(() => {
        vi.mocked(rentalApi.get).mockResolvedValue(rental({ revision: 2 }))
        return Promise.reject(refusal(RENTAL_MESSAGES.outdated))
      })
      const { user } = await openChange()
      await press(user, 'Salvar')
      await screen.findByRole('region', { name: 'Dados atuais da locação' })

      // Act
      await press(user, 'Salvar')

      // Assert
      await waitFor(() => expect(rentalApi.change).toHaveBeenLastCalledWith('t1', expect.objectContaining({ revision: 2 })))
    })

    it('AC-12 · to a room already taken, offers the one that is free', async () => {
      // Arrange
      vi.mocked(rentalApi.change).mockRejectedValue(refusal('A Sala 2 está ocupada', { taken: { ...TAKEN, free: { id: 'r1', name: 'Sala 1' } } }))
      const { user } = await openChange()
      await choose(user, 'Sala', 'Sala 2')

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await screen.findByRole('button', { name: 'Usar a Sala 1' })).toBeInTheDocument()
    })
  })

  describe('payment', () => {
    it('AC-25 · is marked as paid today', async () => {
      // Arrange
      const { user } = await openRental()
      vi.mocked(rentalApi.get).mockResolvedValue(rental({ paidOn: '2026-12-30', situation: 'paid' }))

      // Act
      await press(user, 'Marcar como pago')

      // Assert
      expect(await findToast('Pagamento registrado.')).toBeInTheDocument()
      expect(await screen.findByText('Pago em 30/12/2026')).toBeInTheDocument()
    })

    it('AC-26 · is undone after asking', async () => {
      // Arrange
      const { user } = await openRental({ paidOn: '2026-12-30' })
      await press(user, 'Desfazer pagamento')

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Desfazer pagamento' }))

      // Assert
      expect(await findToast('Pagamento desfeito.')).toBeInTheDocument()
      expect(rentalApi.undoPayment).toHaveBeenCalledWith('t1')
    })

    it('AC-27 · the refusal to change the amount of a paid one is in the form', async () => {
      // Arrange
      vi.mocked(rentalApi.change).mockRejectedValue(refusal(RENTAL_MESSAGES.undoToChangeAmount))
      const { user } = await openChange({ paidOn: '2026-12-30' })
      fill('Fim', '17:00')

      // Act
      await press(user, 'Salvar')

      // Assert
      expect(await screen.findByText('Desfaça o pagamento para alterar o valor.')).toBeInTheDocument()
    })

    it.each([
      ['with the amount zero', { amount: '0.00' }],
      ['for own use', { amount: null, renterName: null }],
    ])('AC-28 · a rental %s is not paid', async (_, changes) => {
      // Act
      await openRental(changes)

      // Assert
      expect(screen.queryByRole('button', { name: 'Marcar como pago' })).not.toBeInTheDocument()
      expect(screen.queryByText('Pagamento')).not.toBeInTheDocument()
    })
  })

  describe('the payments of the month', () => {
    it('AC-29 · shows the totals and the rentals behind them', async () => {
      // Act
      renderApp('/clinic/payments')

      // Assert
      expect(await screen.findByRole('heading', { name: 'Dezembro de 2026', level: 1 })).toBeInTheDocument()
      const table = await screen.findByRole('table', { name: 'Locações do mês' })
      expect(screen.getAllByRole('definition').map(({ textContent }) => textContent)).toEqual(['R$ 330,00', '3 locações', 'R$ 140,00', '1 locação', 'R$ 380,00', '3 locações'])
      expect(within(table).getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual(['Quando', 'Locatário', 'Sala', 'Situação', 'Valor'])
      expect(cells(within(table).getAllByRole('row')[1])).toEqual(['30/12, 14:00 às 16:00', 'Íris Campos', 'Sala 3', 'A realizar', 'R$ 90,00'])
    })

    it('AC-29 · goes to the month before, in the address', async () => {
      // Arrange
      const { user } = renderApp('/clinic/payments')
      await screen.findByRole('table')

      // Act
      await press(user, 'Mês anterior')

      // Assert
      expect(await screen.findByRole('heading', { name: 'Novembro de 2026' })).toBeInTheDocument()
      expect(location()).toHaveTextContent('/clinic/payments?month=2026-11')
      expect(rentalApi.month).toHaveBeenLastCalledWith(expect.objectContaining({ month: '2026-11', page: 1 }))
    })

    it('AC-31 · a month without rentals is said so', async () => {
      // Arrange
      vi.mocked(rentalApi.month).mockResolvedValue(month({ received: '0.00', due: '0.00', upcoming: '0.00', counts: { received: 0, due: 0, upcoming: 0 }, rentals: [], total: 0 }))

      // Act
      renderApp('/clinic/payments')

      // Assert
      expect(await screen.findByText('Nenhuma locação neste mês.')).toBeInTheDocument()
      expect(screen.getAllByText('R$ 0,00')).toHaveLength(3)
    })

    it('AC-17 · a rental opens over the list', async () => {
      // Arrange
      const { user } = renderApp('/clinic/payments?month=2026-12')
      await user.click(await screen.findByRole('link', { name: '30/12, 14:00 às 16:00, Íris Campos' }))
      await drawer('Locação')

      // Act
      await user.keyboard('{Escape}')

      // Assert
      expect(location()).toHaveTextContent('/clinic/payments?month=2026-12')
    })

    it('AC-34 · a failure offers to try again', async () => {
      // Arrange
      vi.mocked(rentalApi.month).mockRejectedValue(OFFLINE)

      // Act
      renderApp('/clinic/payments')

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    })
  })

  describe('the first page of who only sublets', () => {
    it('AC-32 · shows the day, the month and what is owed', async () => {
      // Act
      renderApp('/home')

      // Assert
      const table = await screen.findByRole('table', { name: 'Locações de hoje' })
      expect(screen.getAllByRole('definition').map(({ textContent }) => textContent)).toEqual(['1em 1 sala', 'R$ 2.860,0021 locações', 'R$ 420,003 locações', '0esperando resposta'])
      expect(cells(within(table).getAllByRole('row')[1])).toEqual(['14:00 às 16:00', 'Íris Campos', 'Sala 3', 'A realizar'])
      expect(screen.getByRole('link', { name: 'Locar sala' })).toHaveAttribute('href', '/clinic/rentals/new')
    })

    it('AC-33 · a day without rentals is said so', async () => {
      // Arrange
      vi.mocked(rentalApi.home).mockResolvedValue(clinicHome({ today: [], rooms: 0 }))

      // Act
      renderApp('/home')

      // Assert
      expect(await screen.findByText('Nenhuma locação hoje.')).toBeInTheDocument()
    })

    it('AC-33 · on the phone each rental is a card', async () => {
      // Arrange
      vi.unstubAllGlobals()

      // Act
      renderApp('/home')

      // Assert
      const cards = await screen.findByRole('list', { name: 'Locações de hoje' })
      expect(within(cards).getByRole('listitem')).toHaveTextContent('14:00 às 16:00Íris CamposSala 3A realizar')
    })

    it('AC-34 · a failure offers to try again', async () => {
      // Arrange
      vi.mocked(rentalApi.home).mockRejectedValue(OFFLINE)

      // Act
      renderApp('/home')

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    })
  })

  it.each([
    ['/clinic', 'Ocupação'],
    ['/clinic/rooms', 'Salas'],
    ['/clinic/payments', 'Recebimentos'],
  ])('AC-1 · who only sublets has %s under "%s" in the menu', async (path, marked) => {
    // Act
    renderApp(path)

    // Assert
    const menu = await screen.findByRole('navigation', { name: 'Menu' })
    expect(within(menu).getByRole('link', { current: 'page' })).toHaveTextContent(marked)
  })

  it('AC-1 · who also sees patients has the occupation as the first tab', async () => {
    // Arrange
    vi.mocked(authApi.refresh).mockResolvedValue(signedIn(true))

    // Act
    renderApp('/clinic')

    // Assert
    const tabs = await screen.findByRole('navigation', { name: 'Partes da clínica' })
    expect(within(tabs).getAllByRole('link').map(({ textContent }) => textContent)).toEqual(['Ocupação', 'Salas', 'Locatários', 'Pedidos', 'Recebimentos'])
    expect(within(tabs).getByRole('link', { name: 'Ocupação' })).toHaveAttribute('aria-current', 'page')
  })
})
