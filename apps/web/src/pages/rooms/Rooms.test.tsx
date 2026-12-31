import { AUTH_MESSAGES, ROOM_MESSAGES, TOO_MANY_ATTEMPTS } from '@favo/shared'
import type { MyAccount, SessionResponse } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, homeApi, myAccountApi, session } from '@/lib/api'
import { roomsApi } from '@/lib/rooms-api'
import { NOTHING } from '@/pages/home/fixtures'
import { FAILURES, OFFLINE } from '@/pages/schedule/test-support'
import { renderApp } from '@/test/render-app'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { found, mine, myRental, myRequest, roomToRent, search } from './fixtures'

const signedIn = (seesPatients = true): SessionResponse => ({
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: {
    id: 'u1',
    name: 'Helena Prado',
    email: 'helena@exemplo.com',
    platformAdmin: false,
    account: { id: 'a1', name: 'Helena Prado', features: { seesPatients, subletsRooms: !seesPatients } },
  },
})
const SAO_PAULO = { city: 'São Paulo', state: 'SP', neighbourhoods: ['Butantã', 'Pinheiros'] }
const CAMPINAS = { city: 'Campinas', state: 'SP', neighbourhoods: ['Cambuí'] }
const IN_PINHEIROS = `city=${encodeURIComponent('São Paulo')}&state=SP&neighbourhood=Pinheiros&weekday=4`
const refusal = (status: number, message: string, extra: object = {}) => new ApiRequestError(status, message, { message, ...extra })

const location = () => new URL(screen.getByTestId('location').textContent, 'http://favo')
const field = (name: string) => screen.getByRole('combobox', { name })
const value = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value
const fill = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } })
const press = (user: UserEvent, name: string) => user.click(screen.getByRole('button', { name }))
const cells = (row: HTMLElement) => [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')].map((cell) => cell.textContent)

async function choose(user: UserEvent, label: string, option: string) {
  await user.click(field(label))
  await user.click(await screen.findByRole('option', { name: option }))
}
async function optionsOf(user: UserEvent, label: string) {
  await user.click(field(label))
  return (await screen.findAllByRole('option')).map(({ textContent }) => textContent)
}
async function openRequest(address = `/rooms/r1/request?${IN_PINHEIROS}&shift=morning`) {
  const view = renderApp(address)
  await screen.findByRole('dialog', { name: 'Tenho interesse' })
  await screen.findByLabelText('Telefone')
  return view
}

// SPEC-035 · Who sees patients finds a room and follows the own rentals; it is Wednesday, 30/12/2026, 11:00 in Brasília
describe('the rooms of others', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T14:00:00Z') })
    wideScreen()
    vi.spyOn(authApi, 'refresh').mockResolvedValue(signedIn())
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    vi.spyOn(myAccountApi, 'get').mockResolvedValue({ name: 'Helena Prado', crp: '06/123456' } as MyAccount)
    vi.spyOn(roomsApi, 'places').mockResolvedValue({ cities: [SAO_PAULO] })
    vi.spyOn(roomsApi, 'search').mockResolvedValue(search())
    vi.spyOn(roomsApi, 'room').mockResolvedValue(roomToRent())
    vi.spyOn(roomsApi, 'ask').mockResolvedValue({ id: 'p1' })
    vi.spyOn(roomsApi, 'mine').mockResolvedValue(mine())
    vi.spyOn(roomsApi, 'readInvite').mockResolvedValue({ placeName: 'Espaço Ipê' })
    vi.spyOn(roomsApi, 'acceptInvite').mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    session.clear()
  })

  describe('search', () => {
    it('AC-1 · shows the rooms found, with what each one costs and when it is free', async () => {
      // Arrange
      vi.mocked(roomsApi.search).mockResolvedValue(search({ rooms: [found(), found({ id: 'r2', name: 'Sala 2', hourlyPrice: null }), found({ id: 'r3', name: 'Sala 3' })], total: 3 }))

      // Act
      renderApp(`/rooms?${IN_PINHEIROS}`)

      // Assert
      expect(await screen.findByRole('heading', { name: '3 salas em Pinheiros', level: 2 })).toBeInTheDocument()
      const cards = screen.getAllByRole('article').map((card) => [...card.children].map(({ textContent }) => textContent))
      expect(cards[0]).toEqual(['Sem foto', 'Sala 1, Espaço Ipê', 'Rua Exemplo, 120, Pinheiros', 'R$ 45,00 por hora, R$ 150,00 por turno', 'Livre quinta de manhã'])
      expect(cards[1][3]).toBe('R$ 150,00 por turno')
    })

    it('AC-2 · with only one city, it comes chosen and is looked for', async () => {
      // Act
      renderApp('/rooms')

      // Assert
      await screen.findByRole('heading', { name: '1 sala em São Paulo' })
      expect(field('Cidade')).toHaveTextContent('São Paulo, SP')
      expect(roomsApi.search).toHaveBeenCalledWith({ city: 'São Paulo', state: 'SP', neighbourhood: null, weekday: null, shift: null, page: 1, size: 10 })
    })

    it('AC-2 · with more than one, asks for the city before looking', async () => {
      // Arrange
      vi.mocked(roomsApi.places).mockResolvedValue({ cities: [CAMPINAS, SAO_PAULO] })

      // Act
      renderApp('/rooms')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.city)).toBeInTheDocument()
      expect(roomsApi.search).not.toHaveBeenCalled()
    })

    it.each([
      ['Cidade', ['Campinas, SP', 'São Paulo, SP']],
      ['Bairro', ['Todos', 'Butantã', 'Pinheiros']],
      ['Dia', ['Qualquer', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']],
      ['Turno', ['Qualquer', 'Manhã', 'Tarde', 'Noite']],
    ])('AC-2 · "%s" offers its choices', async (label, expected) => {
      // Arrange
      vi.mocked(roomsApi.places).mockResolvedValue({ cities: [CAMPINAS, SAO_PAULO] })
      const { user } = renderApp(`/rooms?${IN_PINHEIROS}`)
      await screen.findByRole('heading', { name: '1 sala em Pinheiros' })

      // Act
      const options = await optionsOf(user, label)

      // Assert
      expect(options).toEqual(expected)
    })

    it('AC-2 · what is chosen goes to the address, and another city leaves the neighbourhood', async () => {
      // Arrange
      vi.mocked(roomsApi.places).mockResolvedValue({ cities: [CAMPINAS, SAO_PAULO] })
      const { user } = renderApp(`/rooms?${IN_PINHEIROS}`)
      await screen.findByRole('heading', { name: '1 sala em Pinheiros' })

      // Act
      await choose(user, 'Cidade', 'Campinas, SP')

      // Assert
      expect(Object.fromEntries(location().searchParams)).toEqual({ city: 'Campinas', state: 'SP', weekday: '4' })
      expect(await screen.findByRole('heading', { name: '1 sala em Campinas' })).toBeInTheDocument()
    })

    it('AC-4 · a shift is looked for with the rest', async () => {
      // Arrange
      const { user } = renderApp(`/rooms?${IN_PINHEIROS}`)
      await screen.findByRole('heading', { name: '1 sala em Pinheiros' })

      // Act
      await choose(user, 'Turno', 'Tarde')

      // Assert
      await waitFor(() => expect(roomsApi.search).toHaveBeenLastCalledWith(expect.objectContaining({ neighbourhood: 'Pinheiros', weekday: 4, shift: 'afternoon' })))
    })

    it('AC-5 · a room without a free shift says so', async () => {
      // Arrange
      vi.mocked(roomsApi.search).mockResolvedValue(search({ rooms: [found({ free: null })] }))

      // Act
      renderApp('/rooms')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.noFreeShift)).toBeInTheDocument()
    })

    it('AC-7 · with none, offers the neighbourhood that has some, and changes only it', async () => {
      // Arrange
      vi.mocked(roomsApi.search).mockImplementation(({ neighbourhood }) =>
        Promise.resolve(neighbourhood === 'Butantã' ? search({ rooms: [], total: 0, elsewhere: { neighbourhood: 'Pinheiros', rooms: 3 } }) : search({ total: 3 })),
      )
      const { user } = renderApp(`/rooms?${IN_PINHEIROS.replace('Pinheiros', 'Butant%C3%A3')}`)
      await screen.findByRole('heading', { name: 'Nenhuma sala em Butantã na quinta' })
      const said = screen.getByText('Há 3 salas em Pinheiros, no mesmo dia.')

      // Act
      await press(user, 'Ver salas em Pinheiros')

      // Assert
      expect(await screen.findByRole('heading', { name: '3 salas em Pinheiros' })).toBeInTheDocument()
      expect(said).not.toBeInTheDocument()
      expect(location().search).toBe(`?${IN_PINHEIROS.replace('S%C3%A3o%20Paulo', 'S%C3%A3o+Paulo')}`)
      expect(screen.getByRole('heading', { name: 'Salas' })).toHaveFocus()
    })

    it('AC-7 · with none in the whole city, says what to try', async () => {
      // Arrange
      vi.mocked(roomsApi.search).mockResolvedValue(search({ rooms: [], total: 0 }))

      // Act
      renderApp('/rooms')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.tryAnother)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Ver salas/ })).not.toBeInTheDocument()
    })

    it('AC-8 · without a room in all of Favo there are no filters', async () => {
      // Arrange
      vi.mocked(roomsApi.places).mockResolvedValue({ cities: [] })

      // Act
      renderApp('/rooms')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.none)).toBeInTheDocument()
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    })

    it.each(['places', 'search'] as const)('AC-40 · a failure of the %s is not read as no room', async (what) => {
      // Arrange
      vi.mocked(roomsApi[what]).mockRejectedValue(OFFLINE)

      // Act
      renderApp('/rooms')

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
      expect(screen.queryByText(/Nenhuma sala/)).not.toBeInTheDocument()
    })
  })

  describe('one room', () => {
    it('AC-10 · says what it has, what it costs and when it is free', async () => {
      // Act
      renderApp(`/rooms/r1?${IN_PINHEIROS}`)

      // Assert
      expect(await screen.findByRole('heading', { name: 'Sala 1, Espaço Ipê', level: 1 })).toBeInTheDocument()
      for (const text of [
        'Rua Exemplo, 120, Pinheiros, São Paulo',
        'Sala para até 3 pessoas, com isolamento acústico. O local tem recepção, Wi-Fi e entrada acessível.',
        'R$ 45,00 por hora',
        'R$ 150,00 por turno de 4 horas.',
        'Livre: quinta de manhã, sexta o dia todo.',
        'O Favo mostra a sala e leva o seu pedido. Preço, contrato e pagamento são com quem aluga.',
      ])
        expect(screen.getByText(text)).toBeInTheDocument()
    })

    it('AC-10 · goes back to what was looked for', async () => {
      // Act
      renderApp(`/rooms/r1?${IN_PINHEIROS}`)

      // Assert
      const back = await screen.findByRole('link', { name: 'Salas em Pinheiros' })
      expect(new URL(back.getAttribute('href')!, 'http://favo').searchParams.get('weekday')).toBe('4')
    })

    it('AC-9 · one that left the search leads back to it', async () => {
      // Arrange
      vi.mocked(roomsApi.room).mockRejectedValue(refusal(404, ROOM_MESSAGES.gone))

      // Act
      renderApp('/rooms/r1')

      // Assert
      expect(await screen.findByRole('heading', { name: ROOM_MESSAGES.gone })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Voltar para a busca' })).toHaveAttribute('href', '/rooms')
    })

    it('AC-40 · a failure offers to try again', async () => {
      // Arrange
      vi.mocked(roomsApi.room).mockRejectedValue(OFFLINE)

      // Act
      renderApp('/rooms/r1')

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    })
  })

  describe('request', () => {
    it('AC-12 · comes with the day and the shift of the search, and says what is sent', async () => {
      // Arrange
      vi.mocked(roomsApi.room).mockResolvedValue(roomToRent({ phone: '11912341100' }))

      // Act
      await openRequest()

      // Assert
      expect(field('Dia')).toHaveTextContent('Toda quinta')
      expect(field('Turno')).toHaveTextContent('Manhã')
      expect([value('A partir de'), value('Telefone')]).toEqual(['07/01/2027', '(11) 91234-1100'])
      expect(screen.getByLabelText('Mensagem')).toHaveAccessibleDescription('Opcional. Não cite pacientes.')
      const box = screen.getByRole('region', { name: 'O que Espaço Ipê recebe' })
      expect(await within(box).findByText('Helena Prado, CRP 06/123456, seu telefone e esta mensagem.')).toBeInTheDocument()
    })

    it('AC-12 · without a day in the search, starts from the first free one', async () => {
      // Arrange
      vi.mocked(roomsApi.room).mockResolvedValue(roomToRent({ free: [{ weekday: 5, shifts: ['evening'] }] }))

      // Act
      await openRequest('/rooms/r1/request')

      // Assert
      expect(field('Dia')).toHaveTextContent('Toda sexta')
      expect(field('Turno')).toHaveTextContent('Noite')
      expect(value('A partir de')).toBe('08/01/2027')
    })

    it('AC-12 · says when the first time is, for a date of another weekday', async () => {
      // Arrange
      await openRequest()

      // Act
      fill('A partir de', '08/01/2027')

      // Assert
      expect(screen.getByLabelText('A partir de')).toHaveAccessibleDescription('A primeira vez é 14/01/2027.')
    })

    it('AC-13 · once sent, the room waits for the answer', async () => {
      // Arrange
      const { user } = renderApp(`/rooms/r1?${IN_PINHEIROS}&shift=morning`)
      await user.click(await screen.findByRole('link', { name: 'Tenho interesse' }))
      await screen.findByLabelText('Telefone')
      fill('Telefone', '11912341100')
      fill('Mensagem', 'Gostaria de conhecer a sala.')
      vi.mocked(roomsApi.room).mockResolvedValue(roomToRent({ requested: true }))

      // Act
      await press(user, 'Enviar pedido')

      // Assert
      expect(await findToast('Pedido enviado para Espaço Ipê.')).toBeInTheDocument()
      expect(await screen.findByText('Pedido esperando resposta')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Tenho interesse' })).not.toBeInTheDocument()
      expect(roomsApi.ask).toHaveBeenCalledWith('r1', { weekday: 4, shift: 'morning', startsOn: '2027-01-07', phone: '11912341100', message: 'Gostaria de conhecer a sala.' })
    })

    it('AC-13 · once sent, the focus goes to the title of the page, as the button is gone', async () => {
      // Arrange
      const { user } = await openRequest()
      fill('Telefone', '11912341100')
      vi.mocked(roomsApi.room).mockResolvedValue(roomToRent({ requested: true }))

      // Act
      await press(user, 'Enviar pedido')

      // Assert
      await screen.findByText('Pedido esperando resposta')
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    })

    it('AC-13 · says when the shift chosen already has a rental', async () => {
      // Arrange
      const { user } = await openRequest()

      // Act
      await choose(user, 'Dia', 'Todo domingo')

      // Assert
      expect(screen.getByRole('combobox', { name: 'Turno' })).toHaveAccessibleDescription(expect.stringContaining(ROOM_MESSAGES.notFree))
    })

    it('AC-13 · a single day is asked for without a weekday', async () => {
      // Arrange
      const { user } = await openRequest()
      fill('Telefone', '11912341100')
      await choose(user, 'Dia', 'Um dia só')
      const date = value('Data')

      // Act
      await press(user, 'Enviar pedido')

      // Assert
      expect(date).toBe('07/01/2027')
      await waitFor(() => expect(roomsApi.ask).toHaveBeenCalledWith('r1', expect.objectContaining({ weekday: null, startsOn: '2027-01-07' })))
    })

    it('AC-16 · says what is wrong under each field, and keeps what was typed', async () => {
      // Arrange
      const { user } = await openRequest()
      fill('A partir de', '29/12/2026')
      fill('Telefone', '123')

      // Act
      await press(user, 'Enviar pedido')

      // Assert
      expect(screen.getByLabelText('A partir de')).toHaveAccessibleDescription(ROOM_MESSAGES.startsOn)
      expect(screen.getByLabelText('Telefone')).toHaveAccessibleDescription(ROOM_MESSAGES.phone)
      expect(roomsApi.ask).not.toHaveBeenCalled()
    })

    it.each<[string, ApiRequestError, string]>([
      ['AC-15 · one already waiting', refusal(409, ROOM_MESSAGES.alreadyAsked), ROOM_MESSAGES.alreadyAsked],
      ['AC-16 · too many in a day', refusal(429, TOO_MANY_ATTEMPTS), TOO_MANY_ATTEMPTS],
      ...FAILURES.map(([name, failure]) => [`AC-40 · ${name}`, failure, AUTH_MESSAGES.unexpected] as [string, ApiRequestError, string]),
    ])('%s refuses it, and what was typed stays', async (_, failure, message) => {
      // Arrange
      vi.mocked(roomsApi.ask).mockRejectedValue(failure)
      const { user } = await openRequest()
      fill('Telefone', '11912341100')
      fill('Mensagem', 'Gostaria de conhecer a sala.')

      // Act
      await press(user, 'Enviar pedido')

      // Assert
      expect(await screen.findByText(message)).toBeInTheDocument()
      expect(value('Mensagem')).toBe('Gostaria de conhecer a sala.')
    })
  })

  describe('own rentals', () => {
    it('AC-32 · shows each one with its situation and amount', async () => {
      // Arrange
      vi.mocked(roomsApi.mine).mockResolvedValue(
        mine({
          rentals: [myRental(), myRental({ id: 't2', situation: 'due' }), myRental({ id: 't3', situation: 'paid' }), myRental({ id: 't4', situation: null, amount: '0.00' }), myRental({ id: 't5', status: 'cancelled', situation: null })],
          total: 5,
        }),
      )

      // Act
      renderApp('/rooms/rentals')

      // Assert
      const rows = within(await screen.findByRole('table', { name: 'Minhas locações' })).getAllByRole('row').slice(1)
      expect(cells(rows[0])).toEqual(['30/12, 14:00 às 18:00', 'Espaço Ipê', 'Sala 1', 'A realizar', 'R$ 150,00'])
      expect(rows.map((row) => cells(row)[3])).toEqual(['A realizar', 'Pendente', 'Pago', 'Sem cobrança', 'Cancelada'])
    })

    it.each([
      ['waiting', 'Pedido esperando resposta'],
      ['declined', 'Pedido recusado'],
    ] as const)('AC-33 · a request %s is above the list', async (status, title) => {
      // Arrange
      vi.mocked(roomsApi.mine).mockResolvedValue(mine({ requests: [myRequest({ status })] }))

      // Act
      renderApp('/rooms/rentals')

      // Assert
      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
      expect(screen.getByText('Sala 1, Espaço Ipê. Toda quinta de manhã, desde 07/01/2027.')).toBeInTheDocument()
    })

    it('AC-34 · without any, leads to the search and says what the clinic sees', async () => {
      // Arrange
      vi.mocked(roomsApi.mine).mockResolvedValue(mine({ rentals: [], total: 0 }))

      // Act
      renderApp('/rooms/rentals')

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.noRentals)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Procurar sala' })).toHaveAttribute('href', '/rooms')
      expect(screen.getByText('Só estes horários e pagamentos. Seus pacientes, sua agenda e seus prontuários ficam só com você.')).toBeInTheDocument()
    })

    it('AC-40 · a failure is not read as no rental', async () => {
      // Arrange
      vi.mocked(roomsApi.mine).mockRejectedValue(OFFLINE)

      // Act
      renderApp('/rooms/rentals')

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
      expect(screen.queryByText(ROOM_MESSAGES.noRentals)).not.toBeInTheDocument()
    })
  })

  describe('invitation', () => {
    it('AC-29 · signed out, the sign-in comes back to it and has the way to create an account', async () => {
      // Arrange
      vi.mocked(authApi.refresh).mockRejectedValue(refusal(401, 'Entre para continuar.'))

      // Act
      renderApp('/rental-invite?token=abc')

      // Assert
      expect(await screen.findByRole('link', { name: 'Criar conta' })).toBeInTheDocument()
      expect(location().searchParams.get('next')).toBe('/rental-invite?token=abc')
      expect(screen.getByText(/abra de novo o link do convite/)).toBeInTheDocument()
    })

    it('AC-29 · accepted, opens the own rentals', async () => {
      // Arrange
      const { user } = renderApp('/rental-invite?token=abc')
      await screen.findByText('Espaço Ipê convidou você para ver as locações que faz lá.')

      // Act
      await press(user, 'Aceitar convite')

      // Assert
      expect(await screen.findByRole('table', { name: 'Minhas locações' })).toBeInTheDocument()
      expect(location().pathname).toBe('/rooms/rentals')
      expect(roomsApi.acceptInvite).toHaveBeenCalledWith('abc')
      expect(await findToast(ROOM_MESSAGES.inviteAccepted('Espaço Ipê'))).toBeInTheDocument()
    })

    it.each(['/rental-invite', '/rental-invite?token=abc'])('AC-30 · %s that is not valid says so', async (address) => {
      // Arrange
      vi.mocked(roomsApi.readInvite).mockRejectedValue(refusal(404, ROOM_MESSAGES.invalidInvite))

      // Act
      renderApp(address)

      // Assert
      expect(await screen.findByText(ROOM_MESSAGES.invalidInvite)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Aceitar convite' })).not.toBeInTheDocument()
    })

    it.each([ROOM_MESSAGES.ownInvite, ROOM_MESSAGES.alreadyLinked])('AC-30 · refused with "%s"', async (message) => {
      // Arrange
      vi.mocked(roomsApi.acceptInvite).mockRejectedValue(refusal(409, message))
      const { user } = renderApp('/rental-invite?token=abc')
      await screen.findByRole('button', { name: 'Aceitar convite' })

      // Act
      await press(user, 'Aceitar convite')

      // Assert
      expect(await screen.findByText(message)).toHaveFocus()
    })

    it('AC-30 · an account that does not see patients is told why', async () => {
      // Arrange
      vi.mocked(roomsApi.readInvite).mockRejectedValue(refusal(403, 'Você não tem acesso a esta área.'))

      // Act
      renderApp('/rental-invite?token=abc')

      // Assert
      expect(await screen.findByText(/O convite é para quem atende pacientes/)).toBeInTheDocument()
    })

    it('AC-40 · a failure when accepting leaves the button there', async () => {
      // Arrange
      vi.mocked(roomsApi.acceptInvite).mockRejectedValue(OFFLINE)
      const { user } = renderApp('/rental-invite?token=abc')
      await screen.findByRole('button', { name: 'Aceitar convite' })

      // Act
      await press(user, 'Aceitar convite')

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Aceitar convite' })).toBeEnabled()
    })
  })

  describe('menu and access', () => {
    it('AC-41 · has "Procurar" and "Minhas locações"', async () => {
      // Act
      renderApp('/rooms')

      // Assert
      const tabs = await screen.findByRole('navigation', { name: 'Partes das salas' })
      expect(within(tabs).getAllByRole('link').map(({ textContent }) => textContent)).toEqual(['Procurar', 'Minhas locações'])
    })

    it.each(['/rooms', '/rooms/rentals', '/rooms/r1', '/rooms/r1/request'])('AC-38 · who only sublets leaves %s for the first page', async (address) => {
      // Arrange
      vi.mocked(authApi.refresh).mockResolvedValue(signedIn(false))

      // Act
      renderApp(address)

      // Assert
      await waitFor(() => expect(location().pathname).toBe('/home'))
      expect(roomsApi.places).not.toHaveBeenCalled()
    })
  })
})
