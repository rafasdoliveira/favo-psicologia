import {
  addDays,
  addMonths,
  AUTH_MESSAGES,
  CLINIC_MESSAGES,
  INVITE_DAYS,
  RENTAL_MESSAGES,
  ROOM_MESSAGES,
  saoPauloInstant,
  SESSION_MESSAGES,
  todayInSaoPaulo,
  TOO_MANY_ATTEMPTS,
  weekdayOf,
} from '@favo/shared'
import type { MyRental, ReceivedRequest, Renter } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { platformAdmin } from './support/platform-admin'
import { type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, fakeCrp, fakeEmail, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
const TOMORROW = addDays(TODAY, 1)
/** Two days from now: its weekday and the one of the next three weeks are in the period that is looked at. */
const DAY = addDays(TODAY, 2)
const WEEKDAY = weekdayOf(DAY)
const REQUEST = { weekday: WEEKDAY, shift: 'morning', startsOn: DAY, phone: '(11) 91234-1106', message: 'Gostaria de conhecer a sala.' }
const SHIFT_RENTAL = { charge: 'shift', shift: 'morning', date: DAY, amount: '150' }

// SPEC-035 · Find a room and follow my rentals (needs the database from docker-compose.yml)
describe('rooms to rent', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  beforeEach(() => {
    t.mail.failing = false
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  /** The search sees the rooms of everyone: a city of its own keeps the ones of each test apart. */
  const newCity = () => `Cidade ${randomUUID().slice(0, 8)}`

  async function clinic({ city = newCity(), district = 'Pinheiros', name = 'Espaço Ipê', rooms = ['Sala 1'] }: { city?: string; district?: string; name?: string; rooms?: string[] } = {}) {
    const owner = await signedInPsychologist(t, created)
    const features = (seesPatients: boolean, subletsRooms: boolean) => owner.as('put', '/api/account/features').send({ seesPatients, subletsRooms }).expect(200)
    await features(true, true)
    await owner.as('put', '/api/clinic/place').send({ name, zipCode: '05400000', number: '120', street: 'Rua Exemplo', district, city, state: 'SP', amenities: ['reception'] }).expect(200)
    const room = { seats: 3, hourlyPrice: '45', shiftPrice: '150', amenities: ['soundproofing'], listed: true, outOfUse: false }
    const ids: string[] = []
    for (const roomName of rooms) ids.push((await owner.as('post', '/api/clinic/rooms').send({ ...room, name: roomName }).expect(201)).body.id)
    return {
      ...owner,
      city,
      features,
      rooms: ids,
      changeRoom: (changes: object, id = ids[0]) => owner.as('put', `/api/clinic/rooms/${id}`).send({ ...room, name: 'Sala 1', ...changes }).expect(200),
      rent: (body: object) => owner.as('post', '/api/clinic/rentals').send({ renterId: 'own', roomId: ids[0], charge: 'hour', ...body }).expect(201),
      requests: async () => (await owner.as('get', '/api/clinic/requests').expect(200)).body.requests as ReceivedRequest[],
      accept: (id: string, body: object = {}) => owner.as('post', `/api/clinic/requests/${id}/accept`).send({ ...SHIFT_RENTAL, roomId: ids[0], ...body }),
      decline: (id: string) => owner.as('post', `/api/clinic/requests/${id}/decline`),
      renters: async () => (await owner.as('get', '/api/clinic/renters').expect(200)).body.renters as Renter[],
      addRenter: (body: object = {}) => owner.as('post', '/api/clinic/renters').send({ name: 'Bianca Torres', ...body }),
      changeRenter: (id: string, body: object = {}) => owner.as('put', `/api/clinic/renters/${id}`).send({ name: 'Bianca Torres', ...body }),
    }
  }
  type Clinic = Awaited<ReturnType<typeof clinic>>

  async function psychologist() {
    const marcos = await signedInPsychologist(t, created)
    return {
      ...marcos,
      find: (query: object) => marcos.as('get', '/api/rooms').query({ state: 'SP', ...query }),
      room: (id: string) => marcos.as('get', `/api/rooms/${id}`),
      ask: (roomId: string, body: object = {}) => marcos.as('post', `/api/rooms/${roomId}/requests`).send({ ...REQUEST, ...body }),
      mine: async (query: object = {}) => (await marcos.as('get', '/api/my-rentals').query(query).expect(200)).body as { requests: { id: string; status: string }[]; rentals: MyRental[]; total: number },
      readInvite: (token: string) => marcos.as('post', '/api/rental-invites/read').send({ token }),
      acceptInvite: (token: string) => marcos.as('post', '/api/rental-invites/accept').send({ token }),
    }
  }

  const names = (response: { body: { rooms: { name: string }[] } }) => response.body.rooms.map(({ name }) => name)

  /** A record of `owner` with an invitation sent, and the token of its link. */
  async function invited(owner: Clinic, body: object = {}) {
    const email = fakeEmail()
    const { id } = (await owner.addRenter({ email, invite: true, ...body }).expect(201)).body as Renter
    return { id, email, token: t.mail.lastLinkTo(email, 'rental-invite') }
  }

  describe('search', () => {
    it('AC-1 · brings the rooms free on the day, with the price and the free shifts', async () => {
      // Arrange
      const owner = await clinic({ rooms: ['Sala 1', 'Sala 2'] })
      await owner.rent({ roomId: owner.rooms[1], date: DAY, start: '08:00', end: '22:00' })
      const marcos = await psychologist()

      // Act
      const response = await marcos.find({ city: owner.city, neighbourhood: 'Pinheiros', weekday: WEEKDAY })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        rooms: [
          {
            id: owner.rooms[0],
            name: 'Sala 1',
            placeName: 'Espaço Ipê',
            street: 'Rua Exemplo',
            number: '120',
            district: 'Pinheiros',
            hourlyPrice: '45.00',
            shiftPrice: '150.00',
            free: { weekday: WEEKDAY, shifts: ['morning', 'afternoon', 'evening'] },
            photos: [],
          },
        ],
        total: 1,
        page: 1,
        size: 10,
        elsewhere: null,
      })
    })

    it('AC-3 · two spellings of a neighbourhood are one choice, with the rooms of both', async () => {
      // Arrange
      const city = newCity()
      await clinic({ city, district: 'Vila Mariana', rooms: ['Sala A'] })
      await clinic({ city: city.toUpperCase(), district: 'vila  mariana', rooms: ['Sala B'] })
      const marcos = await psychologist()

      // Act
      const [places, found] = [await marcos.as('get', '/api/rooms/places'), await marcos.find({ city, neighbourhood: 'VILA MARIANA' })]

      // Assert
      expect(places.body.cities.filter((one: { city: string }) => one.city.toLowerCase() === city.toLowerCase())).toEqual([{ city, state: 'SP', neighbourhoods: ['Vila Mariana'] }])
      expect(names(found).sort()).toEqual(['Sala A', 'Sala B'])
    })

    it('AC-4 · a shift brings only the rooms free in it', async () => {
      // Arrange
      const owner = await clinic({ rooms: ['Sala 1', 'Sala 2'] })
      await owner.rent({ date: DAY, start: '14:00', end: '15:00' })
      const marcos = await psychologist()

      // Act
      const response = await marcos.find({ city: owner.city, weekday: WEEKDAY, shift: 'afternoon' })

      // Assert
      expect(names(response)).toEqual(['Sala 2'])
    })

    it('AC-5 · without a day, says the first one with a free shift, and a room all taken is shown too', async () => {
      // Arrange
      const owner = await clinic({ rooms: ['Sala 1', 'Sala 2'] })
      await owner.rent({ date: TOMORROW, start: '07:00', end: '18:00' })
      for (let day = 1; day <= 7; day++) await owner.rent({ roomId: owner.rooms[1], date: addDays(TODAY, day), start: '08:00', end: '22:00' })
      const marcos = await psychologist()

      // Act
      const response = await marcos.find({ city: owner.city })

      // Assert
      expect(response.body.rooms.map(({ free }: { free: unknown }) => free)).toEqual([{ weekday: weekdayOf(TOMORROW), shifts: ['evening'] }, null])
    })

    it.each([
      ['of the last of the 4 weeks', addDays(DAY, 21), ['afternoon', 'evening']],
      ['after the 4 weeks', addDays(DAY, 28), ['morning', 'afternoon', 'evening']],
    ])('AC-6 · a rental of 30 minutes %s', async (_, date, shifts) => {
      // Arrange
      const owner = await clinic()
      await owner.rent({ date, start: '11:30', end: '12:00' })
      const marcos = await psychologist()

      // Act
      const response = await marcos.find({ city: owner.city, weekday: WEEKDAY })

      // Assert
      expect(response.body.rooms[0].free.shifts).toEqual(shifts)
    })

    it('AC-6 · a cancelled rental frees its shift again', async () => {
      // Arrange
      const owner = await clinic()
      const { id } = (await owner.rent({ date: DAY, start: '11:30', end: '12:00' })).body.rentals[0]
      await owner.as('post', `/api/clinic/rentals/${id}/cancel`).send({ scope: 'this' }).expect(200)
      const marcos = await psychologist()

      // Act
      const response = await marcos.find({ city: owner.city, weekday: WEEKDAY })

      // Assert
      expect(response.body.rooms[0].free.shifts).toContain('morning')
    })

    it('AC-7 · without a room, offers the neighbourhood with the most on the same day', async () => {
      // Arrange
      const city = newCity()
      const butanta = await clinic({ city, district: 'Butantã' })
      await butanta.rent({ date: DAY, start: '08:00', end: '22:00' })
      await clinic({ city, district: 'Pinheiros', rooms: ['Sala 1', 'Sala 2'] })
      await clinic({ city, district: 'Lapa' })
      const marcos = await psychologist()

      // Act
      const response = await marcos.find({ city, neighbourhood: 'Butantã', weekday: WEEKDAY })

      // Assert
      expect(response.body).toMatchObject({ rooms: [], total: 0, elsewhere: { neighbourhood: 'Pinheiros', rooms: 2 } })
    })

    it('AC-7 · without a room in the whole city, offers none', async () => {
      // Arrange
      const marcos = await psychologist()

      // Act
      const response = await marcos.find({ city: newCity(), neighbourhood: 'Butantã' })

      // Assert
      expect(response.body).toMatchObject({ rooms: [], elsewhere: null })
    })

    it.each<[string, (owner: Clinic) => Promise<unknown>]>([
      ['not shown to who searches', (owner) => owner.changeRoom({ listed: false })],
      ['out of use', (owner) => owner.changeRoom({ outOfUse: true })],
      ['of an account that stopped subletting', (owner) => owner.features(true, false)],
      ['of a deactivated account', (owner) => t.prisma.account.update({ where: { id: owner.accountId }, data: { active: false } })],
    ])('AC-9 · a room %s is not found', async (_, hide) => {
      // Arrange
      const owner = await clinic()
      await hide(owner)
      const marcos = await psychologist()

      // Act
      const [found, room, asked] = [await marcos.find({ city: owner.city }), await marcos.room(owner.rooms[0]), await marcos.ask(owner.rooms[0])]

      // Assert
      expect(found.body.rooms).toEqual([])
      expect([room.status, room.body.message]).toEqual([404, ROOM_MESSAGES.gone])
      expect(asked.status).toBe(404)
    })

    it('AC-9 · the own rooms are not in the search', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const [found, room] = [await owner.as('get', '/api/rooms').query({ city: owner.city, state: 'SP' }), await owner.as('get', `/api/rooms/${owner.rooms[0]}`)]

      // Assert
      expect(found.body.rooms).toEqual([])
      expect(room.status).toBe(404)
    })

    it('AC-11 · a room says only what who searches may see', async () => {
      // Arrange
      const owner = await clinic()
      const renter = (await owner.addRenter({ name: 'Quitéria Zanotti' })).body as Renter
      await owner.rent({ renterId: renter.id, date: DAY, start: '08:00', end: '09:00', amount: '45' })
      const marcos = await psychologist()

      // Act
      const response = await marcos.room(owner.rooms[0])

      // Assert
      expect(response.body).toEqual({
        id: owner.rooms[0],
        name: 'Sala 1',
        placeName: 'Espaço Ipê',
        street: 'Rua Exemplo',
        number: '120',
        district: 'Pinheiros',
        city: owner.city,
        state: 'SP',
        seats: 3,
        hourlyPrice: '45.00',
        shiftPrice: '150.00',
        amenities: ['soundproofing'],
        placeAmenities: ['reception'],
        free: expect.any(Array),
        photos: [],
        requested: false,
        phone: null,
      })
      expect(response.body.free.find((day: { weekday: number }) => day.weekday === WEEKDAY)).toEqual({ weekday: WEEKDAY, shifts: ['afternoon', 'evening'] })
    })
  })

  describe('request', () => {
    it('AC-13 · is stored, and the room says it waits', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await psychologist()

      // Act
      const response = await marcos.ask(owner.rooms[0])

      // Assert
      expect(response.status).toBe(201)
      expect((await marcos.room(owner.rooms[0])).body).toMatchObject({ requested: true, phone: '11912341106' })
      expect(await owner.requests()).toMatchObject([{ id: response.body.id, weekday: WEEKDAY, shift: 'morning', startsOn: DAY, phone: '11912341106', message: REQUEST.message, status: 'waiting', roomName: 'Sala 1', known: 'no' }])
    })

    it('AC-14 · does not reserve the room, which another person can ask for', async () => {
      // Arrange
      const owner = await clinic()
      const [marcos, lucia] = [await psychologist(), await psychologist()]
      await marcos.ask(owner.rooms[0]).expect(201)

      // Act
      const response = await lucia.ask(owner.rooms[0])

      // Assert
      expect(response.status).toBe(201)
      expect((await lucia.find({ city: owner.city, weekday: WEEKDAY })).body.rooms[0].free.shifts).toContain('morning')
    })

    it('AC-15 · of two sent at the same moment, one is stored', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await psychologist()

      // Act
      const responses = await Promise.all([marcos.ask(owner.rooms[0]), marcos.ask(owner.rooms[0])])

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409])
      expect(responses.find(({ status }) => status === 409)?.body.message).toBe(ROOM_MESSAGES.alreadyAsked)
      expect(await owner.requests()).toHaveLength(1)
    })

    it('AC-16 · says what is wrong in each field and stores nothing', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await psychologist()

      // Act
      const response = await marcos.ask(owner.rooms[0], { weekday: 8, shift: 'night', startsOn: addDays(TODAY, -1), phone: '123', message: 'a'.repeat(501) })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        message: AUTH_MESSAGES.invalidData,
        fields: { weekday: ROOM_MESSAGES.weekday, shift: ROOM_MESSAGES.shift, startsOn: ROOM_MESSAGES.startsOn, phone: ROOM_MESSAGES.phone, message: ROOM_MESSAGES.message },
      })
      expect(await owner.requests()).toEqual([])
    })

    it.each([
      ['a year ahead', addMonths(TODAY, 12), 201],
      ['a day more than a year ahead', addDays(addMonths(TODAY, 12), 1), 400],
    ])('AC-16 · from %s', async (_, startsOn, status) => {
      // Arrange
      const owner = await clinic()
      const marcos = await psychologist()

      // Act
      const response = await marcos.ask(owner.rooms[0], { weekday: null, startsOn })

      // Assert
      expect(response.status).toBe(status)
    })

    it('AC-16 · the 21st request in 24 hours is refused', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await psychologist()
      const row = { accountId: owner.accountId, roomId: owner.rooms[0], requesterId: marcos.accountId, name: 'Marcos Vidal', crp: '06/1', crpKey: '06/1', phone: '11912341106', shift: 'morning', startsOn: new Date(DAY), status: 'declined', waiting: null }
      await t.prisma.roomRequest.createMany({ data: Array.from({ length: 20 }, () => row) })

      // Act
      const response = await marcos.ask(owner.rooms[0])

      // Assert
      expect([response.status, response.body.message]).toEqual([429, TOO_MANY_ATTEMPTS])
    })

    it('AC-16 · two sent at once with 19 before: only one is stored', async () => {
      // Arrange
      const owner = await clinic({ rooms: ['Sala 1', 'Sala 2'] })
      const marcos = await psychologist()
      const row = { accountId: owner.accountId, roomId: owner.rooms[0], requesterId: marcos.accountId, name: 'Marcos Vidal', crp: '06/1', crpKey: '06/1', phone: '11912341106', shift: 'morning', startsOn: new Date(DAY), status: 'declined', waiting: null }
      await t.prisma.roomRequest.createMany({ data: Array.from({ length: 19 }, () => row) })

      // Act
      const responses = await Promise.all([marcos.ask(owner.rooms[0]), marcos.ask(owner.rooms[1])])

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 429])
    })

    it('AC-17 · the name, the CRP and the account come from who is signed in', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await psychologist()
      const { name, crp } = await t.prisma.user.findUniqueOrThrow({ where: { id: marcos.userId } })

      // Act
      await marcos.ask(owner.rooms[0], { name: 'Outra Pessoa', crp: '06/999999', accountId: marcos.accountId, requesterId: owner.accountId }).expect(201)

      // Assert
      expect(await owner.requests()).toMatchObject([{ name, crp }])
    })
  })

  describe('answer', () => {
    /** A request of a new psychologist for the first room of `owner`. */
    async function asked(owner: Clinic, body: object = {}) {
      const marcos = await psychologist()
      const { id } = (await marcos.ask(owner.rooms[0], body).expect(201)).body as { id: string }
      const { crp } = await t.prisma.user.findUniqueOrThrow({ where: { id: marcos.userId } })
      return { ...marcos, id, crp: crp as string }
    }

    it('AC-20 · creates the renter, linked, and books every week', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await asked(owner)

      // Act
      const response = await owner.accept(marcos.id, { repeatUntil: addDays(DAY, 14) })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.rentals).toHaveLength(3)
      expect(await owner.renters()).toMatchObject([{ name: 'Ana Souza', crp: marcos.crp, phone: '11912341106', access: 'linked' }])
      expect(await owner.requests()).toMatchObject([{ status: 'accepted', known: 'linked' }])
      expect((await marcos.mine()).rentals).toHaveLength(3)
    })

    it('AC-19 · without an amount, is refused with the message of the rental', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await asked(owner)

      // Act
      const response = await owner.accept(marcos.id, { amount: null })

      // Assert
      expect([response.status, response.body.fields]).toEqual([400, { amount: RENTAL_MESSAGES.amount }])
    })

    it('AC-21 · with the room taken, nothing is stored and the request stays new', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await asked(owner)
      await owner.rent({ date: DAY, start: '11:00', end: '12:00' })

      // Act
      const response = await owner.accept(marcos.id)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.taken.roomName).toBe('Sala 1')
      expect(await owner.renters()).toEqual([])
      expect(await owner.requests()).toMatchObject([{ status: 'waiting' }])
      expect((await marcos.mine()).rentals).toEqual([])
    })

    it('AC-22 · a renter already registered with that CRP is used, with its data', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await asked(owner)
      const renter = (await owner.addRenter({ name: 'Marcos V.', crp: marcos.crp })).body as Renter
      await owner.rent({ renterId: renter.id, date: TOMORROW, start: '08:00', end: '09:00', amount: '45' })
      const before = (await owner.requests())[0].known

      // Act
      await owner.accept(marcos.id).expect(200)

      // Assert
      expect(before).toBe('record')
      expect(await owner.renters()).toMatchObject([{ id: renter.id, name: 'Marcos V.', phone: null, access: 'linked' }])
      expect((await marcos.mine()).rentals).toHaveLength(2)
    })

    it('AC-22 · a CRP linked to another account refuses it', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await asked(owner)
      const { token } = await invited(owner, { crp: marcos.crp })
      const other = await psychologist()
      await other.acceptInvite(token).expect(204)

      // Act
      const response = await owner.accept(marcos.id)

      // Assert
      expect([response.status, response.body.message]).toEqual([409, ROOM_MESSAGES.crpOfAnother])
      expect(await owner.requests()).toMatchObject([{ status: 'waiting' }])
    })

    it('AC-23 · refused, changes nothing else', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await asked(owner)

      // Act
      const response = await owner.decline(marcos.id)

      // Assert
      expect(response.status).toBe(204)
      expect(await owner.requests()).toMatchObject([{ status: 'declined' }])
      expect(await owner.renters()).toEqual([])
    })

    it('AC-24 · of two answers at the same moment, only the first counts', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await asked(owner)

      // Act
      const responses = await Promise.all([owner.accept(marcos.id), owner.accept(marcos.id), owner.decline(marcos.id)])

      // Assert
      const refused = responses.filter(({ status }) => status === 409)
      expect(refused.map(({ body }) => body.message)).toEqual([ROOM_MESSAGES.alreadyAnswered, ROOM_MESSAGES.alreadyAnswered])
      const [{ status }] = await owner.requests()
      expect((await marcos.mine()).rentals).toHaveLength(status === 'accepted' ? 1 : 0)
    })

    it('AC-24 · two requests of the same person accepted at once make one renter', async () => {
      // Arrange
      const owner = await clinic({ rooms: ['Sala 1', 'Sala 2'] })
      const marcos = await asked(owner)
      const second = (await marcos.ask(owner.rooms[1]).expect(201)).body as { id: string }

      // Act
      const responses = await Promise.all([owner.accept(marcos.id), owner.accept(second.id, { roomId: owner.rooms[1] })])

      // Assert
      expect(responses.map(({ status }) => status)).toEqual([200, 200])
      expect(await owner.renters()).toHaveLength(1)
    })

    it('AC-25 · the first page of the clinic counts the new ones', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await asked(owner)
      await asked(owner)
      await owner.decline(marcos.id).expect(204)

      // Act
      const response = await owner.as('get', '/api/clinic/home')

      // Assert
      expect(response.body.newRequests).toBe(1)
    })

    it('AC-37 · the request of another clinic is not found', async () => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      const marcos = await asked(owner)

      // Act
      const responses = [await other.accept(marcos.id), await other.decline(marcos.id), await owner.decline(randomUUID()), await owner.decline('abc')]

      // Assert
      expect(responses.map(({ status, body }) => [status, body.message])).toEqual(responses.map(() => [404, ROOM_MESSAGES.requestNotFound]))
      expect(await owner.requests()).toMatchObject([{ status: 'waiting' }])
      expect(await other.requests()).toEqual([])
    })
  })

  describe('invitation', () => {
    it('AC-26 · without an e-mail, is refused', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.addRenter({ invite: true })

      // Assert
      expect([response.status, response.body.fields]).toEqual([400, { email: CLINIC_MESSAGES.inviteEmail }])
      expect(await owner.renters()).toEqual([])
    })

    it('AC-27 · goes to the address, with a link stored only as a hash', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const { email, token } = await invited(owner)

      // Assert
      expect(t.mail.to(email).map(({ subject }) => subject)).toEqual(['Espaço Ipê convidou você para ver suas locações no Favo'])
      expect(await owner.renters()).toMatchObject([{ access: 'invited', linkedAt: null }])
      const stored = await t.prisma.renter.findFirstOrThrow({ where: { accountId: owner.accountId } })
      expect(JSON.stringify(stored)).not.toContain(token)
      const days = (stored.inviteExpiresAt!.getTime() - Date.now()) / 86_400_000
      expect(Math.round(days)).toBe(INVITE_DAYS)
    })

    it('AC-27 · sent again, voids the link before', async () => {
      // Arrange
      const owner = await clinic()
      const { id, email, token } = await invited(owner)
      const marcos = await psychologist()

      // Act
      await owner.changeRenter(id, { email, invite: true, resend: true }).expect(200)

      // Assert
      expect((await marcos.readInvite(token)).status).toBe(404)
      expect((await marcos.readInvite(t.mail.lastLinkTo(email, 'rental-invite'))).body).toEqual({ placeName: 'Espaço Ipê' })
    })

    it('AC-27 · another correction does not send it again', async () => {
      // Arrange
      const owner = await clinic()
      const { id, email } = await invited(owner)

      // Act
      await owner.changeRenter(id, { email, phone: '11912341102', invite: true }).expect(200)

      // Assert
      expect(t.mail.to(email)).toHaveLength(1)
    })

    it('AC-27 · to another address, a new link voids the one before', async () => {
      // Arrange
      const owner = await clinic()
      const { id, token } = await invited(owner)
      const corrected = fakeEmail()
      const marcos = await psychologist()

      // Act
      await owner.changeRenter(id, { email: corrected, invite: true }).expect(200)

      // Assert
      expect(t.mail.to(corrected)).toHaveLength(1)
      expect((await marcos.readInvite(token)).status).toBe(404)
    })

    it('AC-27 · the 31st in a day is refused, before anything is saved', async () => {
      // Arrange
      const owner = await clinic()
      const { id, email } = await invited(owner)
      for (let i = 0; i < 29; i++) await owner.changeRenter(id, { email, invite: true, resend: true }).expect(200)

      // Act
      const response = await owner.changeRenter(id, { name: 'Outro Nome', email, invite: true, resend: true })

      // Assert
      expect([response.status, response.body.message]).toEqual([429, TOO_MANY_ATTEMPTS])
      expect(await owner.renters()).toMatchObject([{ name: 'Bianca Torres' }])
    })

    it('AC-28 · with the e-mail failing, the renter is stored and the answer says so', async () => {
      // Arrange
      const owner = await clinic()
      t.mail.failing = true

      // Act
      const response = await owner.addRenter({ email: fakeEmail(), invite: true })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ access: 'record', inviteFailed: true })
      expect(await owner.renters()).toMatchObject([{ id: response.body.id, access: 'record' }])
    })

    it('AC-29 · accepted, links the record, whose rentals are seen', async () => {
      // Arrange
      const owner = await clinic()
      const { id, token } = await invited(owner)
      await owner.rent({ renterId: id, date: DAY, start: '08:00', end: '12:00', amount: '150' })
      const marcos = await psychologist()

      // Act
      const response = await marcos.acceptInvite(token)

      // Assert
      expect(response.status).toBe(204)
      expect(await owner.renters()).toMatchObject([{ access: 'linked', linkedAt: expect.any(String) }])
      expect((await marcos.mine()).rentals).toMatchObject([{ placeName: 'Espaço Ipê', roomName: 'Sala 1', amount: '150.00' }])
    })

    it.each<[string, (owner: Clinic, invite: { id: string; token: string }) => Promise<unknown>]>([
      ['expired', (owner) => t.prisma.renter.updateMany({ where: { accountId: owner.accountId }, data: { inviteExpiresAt: new Date(Date.now() - 1000) } })],
      ['used', async (_, { token }) => (await psychologist()).acceptInvite(token).expect(204)],
      ['voided', (owner, { id }) => owner.changeRenter(id, { invite: false }).expect(200)],
    ])('AC-30 · a link %s is not valid', async (_, spoil) => {
      // Arrange
      const owner = await clinic()
      const invite = await invited(owner)
      await spoil(owner, invite)
      const marcos = await psychologist()

      // Act
      const responses = [await marcos.readInvite(invite.token), await marcos.acceptInvite(invite.token), await marcos.acceptInvite('abc')]

      // Assert
      expect(responses.map(({ status, body }) => [status, body.message])).toEqual(responses.map(() => [404, ROOM_MESSAGES.invalidInvite]))
      expect((await marcos.mine()).rentals).toEqual([])
    })

    it('AC-30 · the account of the clinic itself is told so', async () => {
      // Arrange
      const owner = await clinic()
      const { token } = await invited(owner)

      // Act
      const response = await owner.as('post', '/api/rental-invites/accept').send({ token })

      // Assert
      expect([response.status, response.body.message]).toEqual([409, ROOM_MESSAGES.ownInvite])
    })

    it('AC-30 · an account already linked to another record of the clinic is told so', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await psychologist()
      await marcos.acceptInvite((await invited(owner)).token).expect(204)
      const { token } = await invited(owner)

      // Act
      const response = await marcos.acceptInvite(token)

      // Assert
      expect([response.status, response.body.message]).toEqual([409, ROOM_MESSAGES.alreadyLinked])
    })

    it('AC-31 · unmarked, the person no longer sees the rentals and nothing is deleted', async () => {
      // Arrange
      const owner = await clinic()
      const { id, email, token } = await invited(owner)
      await owner.rent({ renterId: id, date: DAY, start: '08:00', end: '12:00', amount: '150' })
      const marcos = await psychologist()
      await marcos.acceptInvite(token).expect(204)

      // Act
      const response = await owner.changeRenter(id, { email, invite: false })

      // Assert
      expect(response.body).toMatchObject({ access: 'record', linkedAt: null })
      expect((await marcos.mine()).rentals).toEqual([])
      expect(await t.prisma.rental.count({ where: { accountId: owner.accountId } })).toBe(1)
    })

    it('AC-31 · a correction that says nothing of it leaves the access as it is', async () => {
      // Arrange
      const owner = await clinic()
      const { id, email, token } = await invited(owner)
      await (await psychologist()).acceptInvite(token).expect(204)

      // Act
      const response = await owner.changeRenter(id, { email })

      // Assert
      expect(response.body.access).toBe('linked')
    })
  })

  describe('own rentals', () => {
    /** A psychologist linked to a record of `owner`, by an invitation. */
    async function linked(owner: Clinic) {
      const { id, token } = await invited(owner)
      const marcos = await psychologist()
      await marcos.acceptInvite(token).expect(204)
      return { ...marcos, renterId: id }
    }

    it('AC-32 · the ones still to end first, the nearest before, and then the ones that ended', async () => {
      // Arrange
      const [ipe, vereda] = [await clinic(), await clinic({ name: 'Casa Vereda' })]
      const marcos = await linked(ipe)
      const { token, id } = await invited(vereda)
      await marcos.acceptInvite(token).expect(204)
      const time = { start: '08:00', end: '12:00', amount: '150' }
      for (const days of [3, 1, -2, -1]) await ipe.rent({ ...time, renterId: marcos.renterId, date: addDays(TODAY, days) })
      await vereda.rent({ ...time, renterId: id, date: addDays(TODAY, 2) })

      // Act
      const pages = [await marcos.mine({ page: 1, size: 2 }), await marcos.mine({ page: 2, size: 2 }), await marcos.mine({ page: 3, size: 2 })]

      // Assert
      expect(pages.flatMap(({ rentals }) => rentals.map(({ start }) => start))).toEqual([1, 2, 3, -1, -2].map((days) => saoPauloInstant(addDays(TODAY, days), '08:00').toISOString()))
      expect(pages.map(({ total }) => total)).toEqual([5, 5, 5])
      expect(pages[0].rentals[1].placeName).toBe('Casa Vereda')
    })

    it('AC-32 · says the situation of each one', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await linked(owner)
      const rent = async (days: number, amount = '150') => (await owner.rent({ renterId: marcos.renterId, date: addDays(TODAY, days), start: '08:00', end: '12:00', amount })).body.rentals[0].id as string
      await rent(4)
      await owner.as('post', `/api/clinic/rentals/${await rent(3)}/cancel`).send({ scope: 'this' }).expect(200)
      await rent(2, '0')
      await rent(-1)
      await owner.as('put', `/api/clinic/rentals/${await rent(-2)}/payment`).expect(200)

      // Act
      const { rentals } = await marcos.mine()

      // Assert
      expect(rentals.map(({ status, situation }) => [status, situation])).toEqual([
        ['scheduled', null],
        ['cancelled', null],
        ['scheduled', 'upcoming'],
        ['scheduled', 'due'],
        ['scheduled', 'paid'],
      ])
    })

    it('AC-33 · shows the requests waiting, and one refused for 30 days', async () => {
      // Arrange
      const owner = await clinic({ rooms: ['Sala 1', 'Sala 2', 'Sala 3'] })
      const marcos = await psychologist()
      const ids: string[] = []
      for (const room of owner.rooms) ids.push(((await marcos.ask(room).expect(201)).body as { id: string }).id)
      await owner.decline(ids[1]).expect(204)
      await owner.decline(ids[2]).expect(204)
      await t.prisma.roomRequest.update({ where: { id: ids[2] }, data: { answeredAt: new Date(Date.now() - 31 * 86_400_000) } })

      // Act
      const { requests } = await marcos.mine()

      // Assert
      expect(requests).toEqual([
        { id: ids[1], roomName: 'Sala 2', placeName: 'Espaço Ipê', weekday: WEEKDAY, shift: 'morning', startsOn: DAY, status: 'declined' },
        { id: ids[0], roomName: 'Sala 1', placeName: 'Espaço Ipê', weekday: WEEKDAY, shift: 'morning', startsOn: DAY, status: 'waiting' },
      ])
    })

    it('AC-35 · a clinic that stops subletting leaves the rentals and the requests as they are', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await linked(owner)
      await owner.rent({ renterId: marcos.renterId, date: DAY, start: '08:00', end: '12:00', amount: '150' })
      await marcos.ask(owner.rooms[0]).expect(201)

      // Act
      await owner.features(true, false)

      // Assert
      expect(await marcos.mine()).toMatchObject({ requests: [{ status: 'waiting' }], rentals: [{ roomName: 'Sala 1' }] })
    })

    it('AC-36 · the rentals of another renter, or of a record not linked, are not there', async () => {
      // Arrange
      const owner = await clinic()
      const [marcos, lucia] = [await linked(owner), await linked(owner)]
      const record = (await owner.addRenter({ name: 'Ana Souza', crp: fakeCrp() })).body as Renter
      await owner.rent({ renterId: lucia.renterId, date: DAY, start: '08:00', end: '09:00', amount: '45' })
      await owner.rent({ renterId: record.id, date: DAY, start: '10:00', end: '11:00', amount: '45' })
      await owner.rent({ date: DAY, start: '12:00', end: '13:00' })

      // Act
      const { rentals, total } = await marcos.mine()

      // Assert
      expect([rentals, total]).toEqual([[], 0])
    })
  })

  describe('access', () => {
    const OF_WHO_SEARCHES: [method: 'get' | 'post', path: string][] = [
      ['get', '/api/rooms/places'],
      ['get', '/api/rooms'],
      ['get', `/api/rooms/${randomUUID()}`],
      ['post', `/api/rooms/${randomUUID()}/requests`],
      ['get', '/api/my-rentals'],
      ['post', '/api/rental-invites/read'],
      ['post', '/api/rental-invites/accept'],
    ]
    const OF_WHO_SUBLETS: [method: 'get' | 'post', path: string][] = [
      ['get', '/api/clinic/requests'],
      ['post', `/api/clinic/requests/${randomUUID()}/accept`],
      ['post', `/api/clinic/requests/${randomUUID()}/decline`],
    ]
    const refusals = async (as: Psychologist['as'], routes: typeof OF_WHO_SEARCHES) => {
      const responses = await Promise.all(routes.map(([method, path]) => as(method, path).send({})))
      return responses.map(({ status, body }) => [status, body.message as string])
    }
    const refused = (routes: unknown[]) => routes.map(() => [403, 'Você não tem acesso a esta área.'])

    it('AC-38 · who only sublets does not search', async () => {
      // Arrange
      const owner = await clinic()
      await owner.features(false, true)

      // Act
      const answers = await refusals(owner.as, OF_WHO_SEARCHES)

      // Assert
      expect(answers).toEqual(refused(OF_WHO_SEARCHES))
    })

    it('AC-38 · who does not sublet does not answer', async () => {
      // Arrange
      const marcos = await psychologist()

      // Act
      const answers = await refusals(marcos.as, OF_WHO_SUBLETS)

      // Assert
      expect(answers).toEqual(refused(OF_WHO_SUBLETS))
    })

    it('AC-38 · a platform admin sees none of it', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)
      const routes = [...OF_WHO_SEARCHES, ...OF_WHO_SUBLETS]

      // Act
      const answers = await refusals(admin.as, routes)

      // Assert
      expect(answers).toEqual(refused(routes))
    })

    it('AC-38 · every route asks to sign in', async () => {
      // Arrange
      const routes = [...OF_WHO_SEARCHES, ...OF_WHO_SUBLETS]

      // Act
      const responses = await Promise.all(routes.map(([method, path]) => request(t.app.getHttpServer())[method](path).send({})))

      // Assert
      expect(responses.map(({ status, body }) => [status, body.message])).toEqual(routes.map(() => [401, SESSION_MESSAGES.signInRequired]))
    })

    it('AC-39 · no log line has the person, the phone, the message or the token', async () => {
      // Arrange
      const owner = await clinic()
      const marcos = await psychologist()
      const { crp } = await t.prisma.user.findUniqueOrThrow({ where: { id: marcos.userId } })
      t.logger.lines.length = 0

      // Act
      const { id } = (await marcos.ask(owner.rooms[0]).expect(201)).body as { id: string }
      await owner.accept(id).expect(200)
      const { token, email } = await invited(owner, { name: 'Quitéria Zanotti' })
      await marcos.acceptInvite(token).expect(409)
      t.mail.failing = true
      await owner.addRenter({ name: 'Quitéria Zanotti', email, invite: true }).expect(201)

      // Assert
      const logged = t.logger.lines.join('\n')
      expect(logged).toContain('Failed to send an invitation (MailRefused)')
      for (const secret of ['Zanotti', 'Ana Souza', crp as string, '11912341106', 'conhecer a sala', token, email]) expect(logged).not.toContain(secret)
    })
  })
})
