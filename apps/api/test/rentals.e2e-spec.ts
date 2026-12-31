import { addDays, addMonths, RENTAL_MESSAGES, saoPauloInstant, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { RentalSummary } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { platformAdmin } from './support/platform-admin'
import { signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const PLACE = { name: 'Espaço Ipê', zipCode: '04000000', number: '300', street: 'Rua Ilustração', district: 'Vila Mariana', city: 'São Paulo', state: 'SP' }
const DATE = '2031-03-13'
const BASE = { charge: 'hour', date: DATE, start: '14:00', end: '16:00', amount: '90' }
const at = (time: string, date = DATE) => saoPauloInstant(date, time).toISOString()

// SPEC-034 · Rent the rooms and record what is paid (needs the database from docker-compose.yml)
describe('rentals', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  async function clinic(roomNames = ['Sala 1', 'Sala 2', 'Sala 3']) {
    const owner = await signedInPsychologist(t, created)
    await owner.as('put', '/api/account/features').send({ seesPatients: true, subletsRooms: true }).expect(200)
    await owner.as('put', '/api/clinic/place').send(PLACE).expect(200)
    const room = { seats: 3, hourlyPrice: '45', shiftPrice: '160', listed: true, outOfUse: false }
    const rooms: string[] = []
    for (const name of roomNames) rooms.push((await owner.as('post', '/api/clinic/rooms').send({ ...room, name }).expect(201)).body.id)
    const renterOf = async (name: string) => (await owner.as('post', '/api/clinic/renters').send({ name }).expect(201)).body.id as string
    const renterId = await renterOf('Íris Campos')
    const path = '/api/clinic/rentals'
    const rent = (body: object = {}) => owner.as('post', path).send({ ...BASE, renterId, roomId: rooms[0], ...body })
    return {
      ...owner,
      rooms,
      renterId,
      renterOf,
      rent,
      /** The ids of what was booked. */
      rented: async (body: object = {}) => (await rent(body).expect(201)).body.rentals.map(({ id }: RentalSummary) => id) as string[],
      changeRoom: (id: string, name: string, changes: object) => owner.as('put', `/api/clinic/rooms/${id}`).send({ ...room, name, ...changes }).expect(200),
      day: async (date = DATE) => (await owner.as('get', path).query({ date }).expect(200)).body.rentals as RentalSummary[],
      rental: (id: string) => owner.as('get', `${path}/${id}`),
      changeRental: (id: string, body: object = {}) => owner.as('put', `${path}/${id}`).send({ ...BASE, roomId: rooms[0], scope: 'this', revision: 1, ...body }),
      cancelRental: (id: string, scope = 'this') => owner.as('post', `${path}/${id}/cancel`).send({ scope }),
      payRental: (id: string) => owner.as('put', `${path}/${id}/payment`),
      undoRental: (id: string) => owner.as('delete', `${path}/${id}/payment`),
      payments: (query: object) => owner.as('get', '/api/clinic/payments').query(query),
      home: () => owner.as('get', '/api/clinic/home'),
    }
  }

  const WEEKLY = { charge: 'shift', shift: 'morning', date: '2031-01-09', repeatUntil: '2031-01-30', amount: '160' }

  describe('occupation', () => {
    it('AC-3 · a rental late at night is on its day of Brasília', async () => {
      // Arrange
      const owner = await clinic()
      await owner.rented({ start: '22:30', end: '23:30' })

      // Act
      const [today, tomorrow] = [await owner.day(), await owner.day(addDays(DATE, 1))]

      // Assert
      expect(today).toMatchObject([{ start: at('22:30'), roomName: 'Sala 1', renterName: 'Íris Campos' }])
      expect(tomorrow).toEqual([])
    })

    it('AC-2 · refuses a date that is not real', async () => {
      // Arrange
      const owner = await clinic([])

      // Act
      const response = await owner.as('get', '/api/clinic/rentals').query({ date: '2031-02-30' })

      // Assert
      expect(response.status).toBe(400)
    })
  })

  describe('rent', () => {
    it('AC-7 · rents a room by the hour', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.rent()

      // Assert
      expect(response.status).toBe(201)
      expect(response.body.rentals).toEqual([
        { id: expect.any(String), roomId: owner.rooms[0], roomName: 'Sala 1', renterName: 'Íris Campos', start: at('14:00'), end: at('16:00'), amount: '90.00', situation: 'upcoming' },
      ])
      expect(await owner.day()).toEqual(response.body.rentals)
    })

    it('AC-8 · rents every week, the last date included, in one series', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.rent(WEEKLY)

      // Assert
      const rentals = response.body.rentals as RentalSummary[]
      expect(rentals.map(({ start }) => start)).toEqual(['2031-01-09', '2031-01-16', '2031-01-23', '2031-01-30'].map((date) => at('08:00', date)))
      expect(rentals.map(({ amount }) => amount)).toEqual(['160.00', '160.00', '160.00', '160.00'])
      const series = await t.prisma.rental.findMany({ where: { accountId: owner.accountId }, select: { seriesId: true }, distinct: ['seriesId'] })
      expect(series).toEqual([{ seriesId: expect.any(String) }])
    })

    it('AC-10 · "Uso próprio" takes the room without an amount', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.rent({ renterId: 'own', amount: '90' })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body.rentals).toMatchObject([{ renterName: null, amount: null, situation: null }])
    })

    it.each([
      ['nothing chosen', { renterId: '', roomId: '', charge: 'x', date: 'x' }, { renterId: RENTAL_MESSAGES.renter, roomId: RENTAL_MESSAGES.room, charge: RENTAL_MESSAGES.charge, date: RENTAL_MESSAGES.date }],
      ['an end before the start', { start: '14:00', end: '14:00' }, { end: RENTAL_MESSAGES.end }],
      ['no times', { renterId: '', start: null, end: '25:00' }, { renterId: RENTAL_MESSAGES.renter, start: RENTAL_MESSAGES.time, end: RENTAL_MESSAGES.time }],
      ['a shift not chosen', { charge: 'shift' }, { shift: RENTAL_MESSAGES.shift }],
      ['a last date not after the first', { repeatUntil: DATE }, { repeatUntil: RENTAL_MESSAGES.until }],
      ['more than one year', { repeatUntil: addDays(addMonths(DATE, 12), 1) }, { repeatUntil: RENTAL_MESSAGES.until }],
      ['no amount', { amount: null }, { amount: RENTAL_MESSAGES.amount }],
      ['an amount too high', { amount: '100000' }, { amount: RENTAL_MESSAGES.amount }],
    ])('AC-11 · refuses %s and creates nothing', async (_, body, fields) => {
      // Arrange
      const owner = await clinic(['Sala 1'])

      // Act
      const response = await owner.rent(body)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toMatchObject(fields)
      expect(await t.prisma.rental.count({ where: { accountId: owner.accountId } })).toBe(0)
    })

    it('AC-11 · refuses a room out of use', async () => {
      // Arrange
      const owner = await clinic()
      await owner.changeRoom(owner.rooms[0], 'Sala 1', { outOfUse: true })

      // Act
      const response = await owner.rent()

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ roomId: RENTAL_MESSAGES.room })
    })
  })

  describe('a room already taken', () => {
    it('AC-12 · refuses it and offers the first room free', async () => {
      // Arrange
      const owner = await clinic()
      await owner.rented({ end: '18:00' })

      // Act
      const response = await owner.rent()

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({
        message: 'A Sala 1 está ocupada',
        taken: { roomName: 'Sala 1', dates: 1, of: 1, clashes: [{ renterName: 'Íris Campos', start: at('14:00'), end: at('18:00') }], more: 0, free: { id: owner.rooms[1], name: 'Sala 2' } },
      })
      expect(await owner.day()).toHaveLength(1)
    })

    it('AC-13 · offers no room taken or out of use', async () => {
      // Arrange
      const owner = await clinic()
      await owner.rented()
      await owner.rented({ roomId: owner.rooms[1], start: '15:00', end: '17:00' })
      await owner.changeRoom(owner.rooms[2], 'Sala 3', { outOfUse: true })

      // Act
      const response = await owner.rent()

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.taken.free).toBeNull()
    })

    it('AC-14 · refuses the whole series, and offers a room free on all its dates', async () => {
      // Arrange
      const owner = await clinic()
      const over = { start: '09:00', end: '10:00', renterId: 'own' }
      await owner.rented({ ...over, date: '2031-01-16' })
      await owner.rented({ ...over, date: '2031-01-30' })
      await owner.rented({ ...over, date: '2031-01-09', roomId: owner.rooms[1] })

      // Act
      const response = await owner.rent(WEEKLY)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toMatchObject({ message: 'A Sala 1 está ocupada em 2 das 4 datas', taken: { dates: 2, of: 4, more: 0, free: { name: 'Sala 3' } } })
      expect(response.body.taken.clashes.map(({ start }: { start: string }) => start)).toEqual([at('09:00', '2031-01-16'), at('09:00', '2031-01-30')])
      expect(await t.prisma.rental.count({ where: { accountId: owner.accountId } })).toBe(3)
    })

    it('AC-14 · says up to five and how many more', async () => {
      // Arrange
      const owner = await clinic(['Sala 1'])
      await owner.rented({ ...WEEKLY, repeatUntil: '2031-02-27' })

      // Act
      const response = await owner.rent({ ...WEEKLY, repeatUntil: '2031-02-27' })

      // Assert
      expect(response.body.taken).toMatchObject({ dates: 8, of: 8, more: 3 })
      expect(response.body.taken.clashes).toHaveLength(5)
    })

    it('AC-15 · one that ends as another starts is accepted', async () => {
      // Arrange
      const owner = await clinic()
      await owner.rented({ start: '10:00', end: '12:00' })

      // Act
      const response = await owner.rent({ start: '12:00', end: '13:00' })

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-15 · a cancelled rental takes no time', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()
      await owner.cancelRental(id).expect(200)

      // Act
      const response = await owner.rent()

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-16 · of several sent at the same moment, one is stored', async () => {
      // Arrange
      const owner = await clinic()
      const [moving] = await owner.rented({ date: '2031-01-10' })
      const week = { ...WEEKLY, date: DATE, repeatUntil: addDays(DATE, 21), charge: 'hour' }

      // Act
      const responses = await Promise.all([owner.rent(), owner.rent({ start: '15:00', end: '17:00' }), owner.rent(week), owner.changeRental(moving), owner.rent()])

      // Assert
      const statuses = responses.map(({ status }) => status).sort((a, b) => a - b)
      expect(statuses.slice(1)).toEqual([409, 409, 409, 409])
      expect(await owner.day()).toHaveLength(1)
    })
  })

  describe('change and cancel', () => {
    it('AC-17 · answers one rental', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()

      // Act
      const response = await owner.rental(id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id, charge: 'hour', status: 'scheduled', paidOn: null, seriesId: null, revision: 1, amount: '90.00' })
    })

    it('AC-18 · moves a rental and frees its time', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()

      // Act
      const response = await owner.changeRental(id, { start: '16:00', end: '18:00' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ changed: 1, rental: { start: at('16:00'), end: at('18:00'), amount: '90.00', revision: 2 } })
      await owner.rent().expect(201)
    })

    it('AC-18 · moved over its own time, is accepted', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()

      // Act
      const response = await owner.changeRental(id, { start: '15:00', end: '17:00' })

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-19 · changes the room, the charge and the amount', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()

      // Act
      const response = await owner.changeRental(id, { roomId: owner.rooms[1], charge: 'shift', shift: 'afternoon', amount: '150' })

      // Assert
      expect(response.body.rental).toMatchObject({ roomName: 'Sala 2', charge: 'shift', start: at('14:00'), end: at('18:00'), amount: '150.00' })
    })

    it('AC-20 · moves this and the following ones by the same difference', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second] = await owner.rented(WEEKLY)

      // Act
      const response = await owner.changeRental(second, { date: '2031-01-17', start: '09:00', end: '13:00', amount: '160', charge: 'shift', shift: 'afternoon', scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(3)
      const rentals = await t.prisma.rental.findMany({ where: { accountId: owner.accountId }, orderBy: { startsAt: 'asc' } })
      expect(rentals[0]).toMatchObject({ id: first, revision: 1 })
      expect(rentals.map(({ startsAt }) => startsAt.toISOString())).toEqual([at('08:00', '2031-01-09'), at('14:00', '2031-01-17'), at('14:00', '2031-01-24'), at('14:00', '2031-01-31')])
    })

    it('AC-20 · a following one in another room is checked in its room', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second] = await owner.rented({ repeatUntil: addDays(DATE, 7) })
      const nextWeek = addDays(DATE, 7)
      await owner.changeRental(second, { date: nextWeek, roomId: owner.rooms[1] }).expect(200)
      await owner.rented({ date: nextWeek, roomId: owner.rooms[1], start: '16:00', end: '18:00' })

      // Act
      const response = await owner.changeRental(first, { start: '16:00', end: '18:00', scope: 'following' })

      // Assert
      expect(response.status).toBe(409)
      // Never the room the form already has
      expect(response.body.taken).toMatchObject({ roomName: 'Sala 2', dates: 1, of: 2, free: { name: 'Sala 3' } })
      expect((await owner.day())[0].start).toBe(at('14:00'))
    })

    it('AC-16 · a longer time is refused when it would put two of the series together', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second] = await owner.rented({ repeatUntil: addDays(DATE, 14) })
      await owner.changeRental(second, { date: addDays(DATE, 14), start: '16:00', end: '18:00' }).expect(200)

      // Act
      const response = await owner.changeRental(first, { start: '14:00', end: '18:00', scope: 'following' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(RENTAL_MESSAGES.seriesClash)
      expect((await owner.day())[0].end).toBe(at('16:00'))
    })

    it('AC-16 · another room is refused when it would put two of the series together', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second] = await owner.rented({ repeatUntil: addDays(DATE, 14) })
      await owner.changeRental(second, { date: addDays(DATE, 14), roomId: owner.rooms[1] }).expect(200)

      // Act
      const response = await owner.changeRental(first, { roomId: owner.rooms[2], scope: 'following' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(RENTAL_MESSAGES.seriesClash)
    })

    it('AC-20 · to a shift, a following one with a time of its own goes to that shift too', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second] = await owner.rented({ repeatUntil: addDays(DATE, 7) })
      await owner.changeRental(second, { date: addDays(DATE, 7), start: '15:00', end: '17:00' }).expect(200)

      // Act
      await owner.changeRental(first, { charge: 'shift', shift: 'afternoon', amount: '160', scope: 'following' }).expect(200)

      // Assert
      expect((await owner.rental(second)).body).toMatchObject({ charge: 'shift', start: at('14:00', addDays(DATE, 7)), end: at('18:00', addDays(DATE, 7)) })
    })

    it('AC-20 · a following one moved out of the hours of a shift is charged by the hour', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second] = await owner.rented({ repeatUntil: addDays(DATE, 7) })
      await owner.changeRental(second, { date: addDays(DATE, 7), charge: 'shift', shift: 'afternoon', amount: '160' }).expect(200)

      // Act
      await owner.changeRental(first, { start: '15:00', end: '17:00', scope: 'following' }).expect(200)

      // Assert
      expect((await owner.rental(second)).body).toMatchObject({ charge: 'hour', amount: '160.00', start: at('15:00', addDays(DATE, 7)), end: at('19:00', addDays(DATE, 7)) })
    })

    it('AC-20 · refuses to take a following one past midnight', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second] = await owner.rented({ repeatUntil: addDays(DATE, 7) })
      await owner.changeRental(second, { date: addDays(DATE, 7), start: '20:00', end: '22:00' }).expect(200)

      // Act
      const response = await owner.changeRental(first, { start: '17:00', end: '19:00', scope: 'following' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ end: RENTAL_MESSAGES.pastMidnight })
    })

    it('AC-20 · cancels this and the following ones', async () => {
      // Arrange
      const owner = await clinic()
      const [, second] = await owner.rented(WEEKLY)

      // Act
      const response = await owner.cancelRental(second, 'following')

      // Assert
      expect(response.body.changed).toBe(3)
      expect(await t.prisma.rental.count({ where: { accountId: owner.accountId, status: 'scheduled' } })).toBe(1)
    })

    it('AC-21 · a cancelled rental leaves the occupation and stays stored', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()

      // Act
      const response = await owner.cancelRental(id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.rental.status).toBe('cancelled')
      expect(await owner.day()).toEqual([])
      expect((await t.prisma.rental.findUniqueOrThrow({ where: { id } })).cancelledAt).not.toBeNull()
    })

    it.each(['changeRental', 'cancelRental', 'payRental', 'undoRental'] as const)('AC-22 · a cancelled rental refuses %s', async (action) => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()
      await owner.cancelRental(id).expect(200)

      // Act
      const response = await owner[action](id)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(RENTAL_MESSAGES.alreadyCancelled)
    })

    it('AC-22 · the following ones already cancelled stay as they are', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second] = await owner.rented(WEEKLY)
      await owner.cancelRental(second).expect(200)

      // Act
      const response = await owner.changeRental(first, { ...WEEKLY, shift: 'afternoon', scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(3)
      expect((await owner.rental(second)).body).toMatchObject({ status: 'cancelled', start: at('08:00', '2031-01-16') })
    })

    it('AC-23 · an outdated form changes nothing', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()
      await owner.changeRental(id, { start: '16:00', end: '18:00' }).expect(200)

      // Act
      const response = await owner.changeRental(id, { start: '08:00', end: '10:00' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(RENTAL_MESSAGES.outdated)
      expect((await owner.rental(id)).body.start).toBe(at('16:00'))
    })

    it('AC-24 · a new price of the room leaves the amount', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()

      // Act
      await owner.changeRoom(owner.rooms[0], 'Sala 1', { hourlyPrice: '80' })

      // Assert
      expect((await owner.rental(id)).body.amount).toBe('90.00')
    })
  })

  describe('payment', () => {
    it('AC-25 · is marked as paid today, also before it happens', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()

      // Act
      const response = await owner.payRental(id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ paidOn: todayInSaoPaulo(), situation: 'paid' })
    })

    it('AC-26 · is undone', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()
      await owner.payRental(id).expect(200)

      // Act
      const response = await owner.undoRental(id)

      // Assert
      expect(response.body).toMatchObject({ paidOn: null, situation: 'upcoming' })
    })

    it('AC-27 · a paid rental keeps its amount', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()
      await owner.payRental(id).expect(200)

      // Act
      const response = await owner.changeRental(id, { amount: '100' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(RENTAL_MESSAGES.undoToChangeAmount)
    })

    it('AC-27 · a paid rental may move with the same amount', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()
      await owner.payRental(id).expect(200)

      // Act
      const response = await owner.changeRental(id, { start: '16:00', end: '18:00' })

      // Assert
      expect(response.body.rental).toMatchObject({ start: at('16:00'), situation: 'paid' })
    })

    it('AC-27 · the following ones already paid move and keep their amount', async () => {
      // Arrange
      const owner = await clinic()
      const [first, second, third] = await owner.rented({ repeatUntil: addDays(DATE, 14) })
      await owner.payRental(second).expect(200)

      // Act
      await owner.changeRental(first, { end: '17:00', amount: '135', scope: 'following' }).expect(200)

      // Assert
      expect((await owner.rental(second)).body).toMatchObject({ amount: '90.00', end: at('17:00', addDays(DATE, 7)) })
      expect((await owner.rental(third)).body.amount).toBe('135.00')
    })

    it.each([
      ['with the amount zero', { amount: '0' }],
      ['for own use', { renterId: 'own' }],
    ])('AC-28 · a rental %s is not paid', async (_, body) => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented(body)

      // Act
      const response = await owner.payRental(id)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(RENTAL_MESSAGES.notCharged)
    })

    it('AC-29 · adds up the month, the most recent first', async () => {
      // Arrange
      const owner = await clinic()
      const last = addMonths(todayInSaoPaulo(), -1).slice(0, 7)
      const [paid] = await owner.rented({ date: `${last}-10` })
      await owner.payRental(paid).expect(200)
      await owner.rented({ date: `${last}-11`, amount: '140.10' })

      // Act
      const response = await owner.payments({ month: last })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ received: '90.00', due: '140.10', upcoming: '0.00', counts: { received: 1, due: 1, upcoming: 0 }, total: 2, page: 1 })
      expect(response.body.rentals.map(({ situation }: RentalSummary) => situation)).toEqual(['due', 'paid'])
    })

    it('AC-29 · what has not started is still to come', async () => {
      // Arrange
      const owner = await clinic()
      await owner.rented()

      // Act
      const response = await owner.payments({ month: '2031-03' })

      // Assert
      expect(response.body).toMatchObject({ upcoming: '90.00', counts: { upcoming: 1 } })
    })

    it('AC-30 · counts in the month of the rental in Brasília, and not of the payment', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented({ date: '2031-03-31', start: '21:30', end: '22:30' })
      await owner.payRental(id).expect(200)

      // Act
      const [march, april] = [await owner.payments({ month: '2031-03' }), await owner.payments({ month: '2031-04' })]

      // Assert
      expect(march.body.received).toBe('90.00')
      expect(april.body.total).toBe(0)
    })

    it('AC-31 · leaves out the cancelled ones and the own use', async () => {
      // Arrange
      const owner = await clinic()
      const [id] = await owner.rented()
      await owner.cancelRental(id).expect(200)
      await owner.rented({ renterId: 'own' })

      // Act
      const response = await owner.payments({ month: '2031-03' })

      // Assert
      expect(response.body).toMatchObject({ received: '0.00', due: '0.00', upcoming: '0.00', rentals: [], total: 0 })
    })

    it.each(['2031-13', 'x', undefined])('AC-31 · refuses the month %s', async (month) => {
      // Arrange
      const owner = await clinic([])

      // Act
      const response = await owner.payments({ month })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ month: RENTAL_MESSAGES.month })
    })
  })

  describe('first page', () => {
    it('AC-32 · has today, the month and what is owed of any date', async () => {
      // Arrange
      const owner = await clinic()
      const today = todayInSaoPaulo()
      const [paid] = await owner.rented({ date: today, start: '00:00', end: '01:00' })
      await owner.payRental(paid).expect(200)
      await owner.rented({ date: today, roomId: owner.rooms[1], start: '00:00', end: '01:00', amount: '0' })
      await owner.rented({ date: today, roomId: owner.rooms[2], renterId: 'own' })
      await owner.rented({ date: '2024-05-02', amount: '140' })

      // Act
      const response = await owner.home()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ rooms: 2, month: { received: '90.00', paid: 1 }, due: { amount: '140.00', rentals: 1 } })
      expect(response.body.today).toHaveLength(2)
    })
  })

  describe('access', () => {
    const id = randomUUID()
    const ROUTES = [
      ['get', `/api/clinic/rentals?date=${DATE}`],
      ['post', '/api/clinic/rentals'],
      ['get', `/api/clinic/rentals/${id}`],
      ['put', `/api/clinic/rentals/${id}`],
      ['post', `/api/clinic/rentals/${id}/cancel`],
      ['put', `/api/clinic/rentals/${id}/payment`],
      ['delete', `/api/clinic/rentals/${id}/payment`],
      ['get', '/api/clinic/payments?month=2031-03'],
      ['get', '/api/clinic/home'],
    ] as const

    it.each(['rental', 'changeRental', 'cancelRental', 'payRental', 'undoRental'] as const)('AC-35 · %s does not find the rental of another account', async (action) => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      const [rentalId] = await owner.rented()

      // Act
      const response = await other[action](rentalId)

      // Assert
      expect(response.status).toBe(404)
      expect(response.body.message).toBe(RENTAL_MESSAGES.notFound)
      expect((await owner.rental(rentalId)).body).toMatchObject({ status: 'scheduled', revision: 1, paidOn: null })
    })

    it.each([randomUUID(), 'abc'])('AC-35 · the id %s is not found', async (rentalId) => {
      // Arrange
      const owner = await clinic([])

      // Act
      const response = await owner.rental(rentalId)

      // Assert
      expect(response.status).toBe(404)
    })

    it.each([
      ['roomId', RENTAL_MESSAGES.room],
      ['renterId', RENTAL_MESSAGES.renter],
    ] as const)('AC-35 · refuses the %s of another account', async (field, message) => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      const theirs = { roomId: other.rooms[0], renterId: other.renterId }

      // Act
      const response = await owner.rent({ [field]: theirs[field] })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ [field]: message })
    })

    it('AC-35 · refuses to move a rental to the room of another account', async () => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      const [rentalId] = await owner.rented()

      // Act
      const response = await owner.changeRental(rentalId, { roomId: other.rooms[0] })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ roomId: RENTAL_MESSAGES.room })
    })

    it('AC-35 · no list has what is of another account', async () => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      await owner.rented()

      // Act
      const [day, month] = [await other.day(), await other.payments({ month: '2031-03' })]

      // Assert
      expect(day).toEqual([])
      expect(month.body.total).toBe(0)
    })

    it('AC-36 · every route is refused to who does not sublet', async () => {
      // Arrange
      const ana = await signedInPsychologist(t, created)

      // Act
      const responses = await Promise.all(ROUTES.map(([method, path]) => ana.as(method, path).send({})))

      // Assert
      expect(responses.map(({ status }) => status)).toEqual(ROUTES.map(() => 403))
    })

    it('AC-36 · every route is refused to a platform admin', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)

      // Act
      const responses = await Promise.all(ROUTES.map(([method, path]) => admin.as(method, path).send({})))

      // Assert
      expect(responses.map(({ status }) => status)).toEqual(ROUTES.map(() => 403))
    })

    it('AC-36 · every route asks to sign in', async () => {
      // Act
      const responses = await Promise.all(ROUTES.map(([method, path]) => request(t.app.getHttpServer())[method](path).send({})))

      // Assert
      expect(responses.map(({ status, body }) => [status, body.message])).toEqual(ROUTES.map(() => [401, SESSION_MESSAGES.signInRequired]))
    })

    it('AC-37 · no log line has the name of a renter', async () => {
      // Arrange
      const owner = await clinic()
      const renterId = await owner.renterOf('Quitéria Zanotti')
      t.logger.lines.length = 0

      // Act
      const [rentalId] = await owner.rented({ renterId })
      await owner.rent({ renterId }).expect(409)
      await owner.changeRental(rentalId, { start: '16:00', end: '18:00' }).expect(200)
      await owner.payments({ month: '2031-03' }).expect(200)

      // Assert
      expect(t.logger.lines.join('\n')).not.toContain('Zanotti')
    })
  })
})
