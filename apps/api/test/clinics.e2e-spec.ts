import { CLINIC_MESSAGES, PATIENT_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { platformAdmin } from './support/platform-admin'
import { signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, fakeCrp, fakeEmail, TestApp } from './support/test-app'

const PLACE = {
  name: 'Espaço Ipê',
  zipCode: '04000-000',
  number: '120, sala 42',
  street: 'Rua Ilustração',
  district: 'Vila Mariana',
  city: 'São Paulo',
  state: 'SP',
  amenities: ['wifi', 'reception'],
}
const ROOM = { name: 'Sala 5', seats: 3, hourlyPrice: '45', shiftPrice: '150.00', amenities: ['couch'], listed: true, outOfUse: false }

// SPEC-033 · Register the place, the rooms and the renters (needs the database from docker-compose.yml)
describe('clinics', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  /** An account that sees patients and sublets rooms. */
  async function clinic({ place = true }: { place?: boolean } = {}) {
    const owner = await signedInPsychologist(t, created)
    await owner.as('put', '/api/account/features').send({ seesPatients: true, subletsRooms: true }).expect(200)
    const result = {
      ...owner,
      place: () => owner.as('get', '/api/clinic/place'),
      savePlace: (body: object = PLACE) => owner.as('put', '/api/clinic/place').send(body),
      rooms: () => owner.as('get', '/api/clinic/rooms'),
      addRoom: (body: object = {}) => owner.as('post', '/api/clinic/rooms').send({ ...ROOM, ...body }),
      changeRoom: (id: string, body: object = {}) => owner.as('put', `/api/clinic/rooms/${id}`).send({ ...ROOM, ...body }),
      renters: () => owner.as('get', '/api/clinic/renters'),
      addRenter: (body: object) => owner.as('post', '/api/clinic/renters').send(body),
      changeRenter: (id: string, body: object) => owner.as('put', `/api/clinic/renters/${id}`).send(body),
    }
    if (place) await result.savePlace().expect(200)
    return result
  }

  const names = (items: { name: string }[]) => items.map((item) => item.name)

  describe('place', () => {
    it('AC-1 · is null while not registered', async () => {
      // Arrange
      const owner = await clinic({ place: false })

      // Act
      const response = await owner.place()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ place: null, photos: [] })
    })

    it('AC-2 · is stored in the account', async () => {
      // Arrange
      const owner = await clinic({ place: false })

      // Act
      const response = await owner.savePlace()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.place).toMatchObject({ name: 'Espaço Ipê', street: 'Rua Ilustração', state: 'SP', amenities: ['reception', 'wifi'] })
      expect((await owner.place()).body).toEqual(response.body)
    })

    it('AC-5 · keeps the CEP without symbols', async () => {
      // Arrange
      const owner = await clinic({ place: false })

      // Act
      const response = await owner.savePlace({ ...PLACE, zipCode: '04000-000' })

      // Assert
      expect(response.body.place.zipCode).toBe('04000000')
    })

    it('AC-3 · is corrected, and the account goes on with one', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.savePlace({ ...PLACE, number: 'S/N', amenities: [] })

      // Assert
      expect(response.body.place).toMatchObject({ number: 'S/N', amenities: [] })
      expect(await t.prisma.clinicPlace.count({ where: { accountId: owner.accountId } })).toBe(1)
    })

    it('AC-4 · invalid fields are refused, each with its message, and change nothing', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.savePlace({ name: 'Ip', zipCode: '0400000', number: ' ', street: 'R', district: '', city: 'S', state: 'XX', amenities: ['pool'] })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({
        name: CLINIC_MESSAGES.placeName,
        zipCode: CLINIC_MESSAGES.zipCode,
        number: CLINIC_MESSAGES.number,
        street: CLINIC_MESSAGES.street,
        district: CLINIC_MESSAGES.district,
        city: CLINIC_MESSAGES.city,
        state: CLINIC_MESSAGES.state,
        'amenities.0': CLINIC_MESSAGES.amenity,
      })
      expect((await owner.place()).body.place.name).toBe(PLACE.name)
    })
  })

  describe('rooms', () => {
    it('AC-6 · needs the place first', async () => {
      // Arrange
      const owner = await clinic({ place: false })

      // Act
      const response = await owner.addRoom()

      // Assert
      expect([response.status, response.body.message]).toEqual([409, CLINIC_MESSAGES.placeFirst])
      expect((await owner.rooms()).body).toEqual({ hasPlace: false, rooms: [] })
    })

    it('AC-8 · registers a room, with the prices in two decimals', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.addRoom()

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ ...ROOM, id: expect.any(String), hourlyPrice: '45.00', shiftPrice: '150.00', outOfUse: false, photos: [] })
      expect((await owner.rooms()).body).toEqual({ hasPlace: true, rooms: [response.body] })
    })

    it('lists them by name, "Sala 2" before "Sala 10"', async () => {
      // Arrange
      const owner = await clinic()
      for (const name of ['Sala 10', 'sala 2', 'Ática']) await owner.addRoom({ name }).expect(201)

      // Act
      const response = await owner.rooms()

      // Assert
      expect(names(response.body.rooms)).toEqual(['Ática', 'sala 2', 'Sala 10'])
    })

    it('AC-10 · one price is enough', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.addRoom({ shiftPrice: null })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ hourlyPrice: '45.00', shiftPrice: null })
    })

    it.each([
      ['AC-10 · no price', { hourlyPrice: null, shiftPrice: null }, { hourlyPrice: CLINIC_MESSAGES.noPrice }],
      ['AC-14 · a price of zero', { hourlyPrice: '0.00' }, { hourlyPrice: CLINIC_MESSAGES.price }],
      ['AC-14 · a price over the limit', { shiftPrice: '100000.00' }, { shiftPrice: CLINIC_MESSAGES.price }],
      ['AC-14 · no name and no one', { name: ' ', seats: 0 }, { name: CLINIC_MESSAGES.roomName, seats: CLINIC_MESSAGES.seats }],
      ['AC-14 · a name of 61 characters', { name: 'a'.repeat(61) }, { name: CLINIC_MESSAGES.roomName }],
      ['AC-14 · 101 people', { seats: 101 }, { seats: CLINIC_MESSAGES.seats }],
      ['AC-14 · half a person', { seats: 1.5 }, { seats: CLINIC_MESSAGES.seats }],
    ])('%s is refused and creates nothing', async (_, body, fields) => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.addRoom(body)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual(fields)
      expect((await owner.rooms()).body.rooms).toEqual([])
    })

    it('AC-11 · refuses a repeated name, whatever the capitals, accents and spaces', async () => {
      // Arrange
      const owner = await clinic()
      await owner.addRoom({ name: 'Sala Água 1' }).expect(201)

      // Act
      const response = await owner.addRoom({ name: ' sala  agua 1 ' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: CLINIC_MESSAGES.roomNameTaken, fields: { name: CLINIC_MESSAGES.roomNameTaken } })
    })

    it('AC-11 · two sent at the same moment register one', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const responses = await Promise.all([owner.addRoom({ name: 'Sala 1' }), owner.addRoom({ name: 'sala 1' })])

      // Assert
      expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([201, 409])
      expect((await owner.rooms()).body.rooms).toHaveLength(1)
    })

    it('AC-11 · another account may have the same name', async () => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      await owner.addRoom().expect(201)

      // Act
      const response = await other.addRoom()

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-12 · corrects a room', async () => {
      // Arrange
      const owner = await clinic()
      const { id } = (await owner.addRoom()).body

      // Act
      const response = await owner.changeRoom(id, { name: 'sala 5', seats: 10, listed: false })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id, name: 'sala 5', seats: 10, listed: false })
      expect((await owner.rooms()).body.rooms).toEqual([response.body])
    })

    it.each([
      ['out of use', false, true],
      ['back in use', true, false],
    ])('AC-13 · puts a room %s', async (_, before, after) => {
      // Arrange
      const owner = await clinic()
      const { id } = (await owner.addRoom()).body
      await owner.changeRoom(id, { outOfUse: before }).expect(200)

      // Act
      const response = await owner.changeRoom(id, { outOfUse: after })

      // Assert
      expect(response.status).toBe(200)
      expect((await owner.rooms()).body.rooms).toMatchObject([{ id, outOfUse: after }])
    })

    it('AC-14 · an invalid correction changes nothing', async () => {
      // Arrange
      const owner = await clinic()
      const room = (await owner.addRoom()).body

      // Act
      const response = await owner.changeRoom(room.id, { seats: 0 })

      // Assert
      expect(response.status).toBe(400)
      expect((await owner.rooms()).body.rooms).toEqual([room])
    })

    it('AC-12 · corrected to the name of another room, is refused', async () => {
      // Arrange
      const owner = await clinic()
      await owner.addRoom({ name: 'Sala 1' }).expect(201)
      const { id } = (await owner.addRoom({ name: 'Sala 2' })).body

      // Act
      const response = await owner.changeRoom(id, { name: 'Sala 1' })

      // Assert
      expect(response.status).toBe(409)
      expect(names((await owner.rooms()).body.rooms)).toEqual(['Sala 1', 'Sala 2'])
    })

    it('AC-13 · has no route to delete a room', async () => {
      // Arrange
      const owner = await clinic()
      const { id } = (await owner.addRoom()).body

      // Act
      const response = await owner.as('delete', `/api/clinic/rooms/${id}`)

      // Assert
      expect(response.status).toBe(404)
      expect((await owner.rooms()).body.rooms).toHaveLength(1)
    })
  })

  describe('renters', () => {
    it('AC-16 · registers a renter and sends nothing to the person', async () => {
      // Arrange
      const owner = await clinic()
      const email = fakeEmail()

      // Act
      const response = await owner.addRenter({ name: 'Lúcia Amaral', crp: '06/678901', phone: '(11) 91234-1105', email: email.toUpperCase() })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ id: expect.any(String), name: 'Lúcia Amaral', crp: '06/678901', phone: '11912341105', email, access: 'record', linkedAt: null, inviteUntil: null })
      expect((await owner.renters()).body).toEqual({ renters: [response.body] })
      expect(t.mail.to(email)).toEqual([])
    })

    it('AC-17 · only the name is enough, for more than one renter', async () => {
      // Arrange
      const owner = await clinic()
      await owner.addRenter({ name: 'Íris Campos' }).expect(201)

      // Act
      const response = await owner.addRenter({ name: 'Bianca Torres', crp: '', phone: '', email: '' })

      // Assert
      expect(response.body).toEqual({ id: expect.any(String), name: 'Bianca Torres', crp: null, phone: null, email: null, access: 'record', linkedAt: null, inviteUntil: null })
      expect(names((await owner.renters()).body.renters)).toEqual(['Bianca Torres', 'Íris Campos'])
    })

    it('AC-18 · refuses a CRP already registered, with or without leading zeros', async () => {
      // Arrange
      const owner = await clinic()
      await owner.addRenter({ name: 'Caio Prates', crp: '06/004700' }).expect(201)

      // Act
      const response = await owner.addRenter({ name: 'Daniel Rocha', crp: '06/4700' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: CLINIC_MESSAGES.crpTaken, fields: { crp: CLINIC_MESSAGES.crpTaken } })
      expect((await owner.renters()).body.renters).toHaveLength(1)
    })

    it('AC-18 · another account may have the same CRP', async () => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      await owner.addRenter({ name: 'Caio Prates', crp: '06/4700' }).expect(201)

      // Act
      const response = await other.addRenter({ name: 'Caio Prates', crp: '06/4700' })

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-19 · nothing tells that the CRP is of someone in Favo', async () => {
      // Arrange
      const [owner, inFavo] = [await clinic(), await clinic()]
      const { crp } = await t.prisma.user.findUniqueOrThrow({ where: { id: inFavo.userId } })
      const unknown = await owner.addRenter({ name: 'Caio Prates', crp: fakeCrp() })

      // Act
      const response = await owner.addRenter({ name: 'Caio Prates', crp })

      // Assert
      expect(response.status).toBe(unknown.status)
      expect(response.body).toEqual({ ...unknown.body, id: expect.any(String), crp })
    })

    it('AC-20 · corrects a renter', async () => {
      // Arrange
      const owner = await clinic()
      const { id } = (await owner.addRenter({ name: 'Caio Prates', crp: '06/4700' })).body

      // Act
      const response = await owner.changeRenter(id, { name: 'Caio Prates Lima', crp: '06/04700', phone: '11912341102' })

      // Assert
      expect(response.status).toBe(200)
      expect((await owner.renters()).body.renters).toEqual([{ id, name: 'Caio Prates Lima', crp: '06/04700', phone: '11912341102', email: null, access: 'record', linkedAt: null, inviteUntil: null }])
    })

    it('AC-20 · invalid fields are refused, each with its message', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.addRenter({ name: 'Lu', crp: '6/1', phone: '123', email: 'lucia@' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({
        name: CLINIC_MESSAGES.renterName,
        crp: CLINIC_MESSAGES.crp,
        phone: PATIENT_MESSAGES.phone,
        email: PATIENT_MESSAGES.email,
      })
      expect((await owner.renters()).body.renters).toEqual([])
    })

    it('AC-20 · an invalid correction changes nothing', async () => {
      // Arrange
      const owner = await clinic()
      const renter = (await owner.addRenter({ name: 'Caio Prates' })).body

      // Act
      const response = await owner.changeRenter(renter.id, { name: 'Lu' })

      // Assert
      expect(response.status).toBe(400)
      expect((await owner.renters()).body.renters).toEqual([renter])
    })

    it('AC-18 · corrected to the CRP of another renter, is refused', async () => {
      // Arrange
      const owner = await clinic()
      await owner.addRenter({ name: 'Bianca Torres', crp: '06/234567' }).expect(201)
      const { id } = (await owner.addRenter({ name: 'Caio Prates' })).body

      // Act
      const response = await owner.changeRenter(id, { name: 'Caio Prates', crp: '06/234567' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.fields).toEqual({ crp: CLINIC_MESSAGES.crpTaken })
    })
  })

  describe('access', () => {
    const ROUTES = [
      ['get', '/api/clinic/place', undefined],
      ['put', '/api/clinic/place', PLACE],
      ['get', '/api/clinic/rooms', undefined],
      ['post', '/api/clinic/rooms', ROOM],
      ['put', `/api/clinic/rooms/${randomUUID()}`, ROOM],
      ['get', '/api/clinic/renters', undefined],
      ['post', '/api/clinic/renters', { name: 'Caio Prates' }],
      ['put', `/api/clinic/renters/${randomUUID()}`, { name: 'Caio Prates' }],
    ] as const

    it('AC-24 · the room and the renter of another account are not found, nor listed', async () => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      const room = (await owner.addRoom()).body
      const renter = (await owner.addRenter({ name: 'Caio Prates' })).body

      // Act
      const responses = [await other.changeRoom(room.id, { name: 'Outra' }), await other.changeRenter(renter.id, { name: 'Outra pessoa' })]

      // Assert
      expect(responses.map(({ status, body }) => [status, body.message])).toEqual([
        [404, CLINIC_MESSAGES.roomNotFound],
        [404, CLINIC_MESSAGES.renterNotFound],
      ])
      expect([(await other.rooms()).body.rooms, (await other.renters()).body.renters]).toEqual([[], []])
      expect([(await owner.rooms()).body.rooms, (await owner.renters()).body.renters]).toEqual([[room], [renter]])
    })

    it.each([randomUUID(), 'abc'])('AC-24 · the id %s is not found', async (id) => {
      // Arrange
      const owner = await clinic()

      // Act
      const responses = [await owner.changeRoom(id), await owner.changeRenter(id, { name: 'Caio Prates' })]

      // Assert
      expect(responses.map((response) => response.status)).toEqual([404, 404])
    })

    it('AC-24 · ignores an account sent in the body', async () => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]

      // Act
      await owner.addRoom({ accountId: other.accountId }).expect(201)

      // Assert
      expect((await other.rooms()).body.rooms).toEqual([])
      expect((await owner.rooms()).body.rooms).toHaveLength(1)
    })

    it.each(ROUTES)('AC-25 · %s %s is refused to who does not sublet', async (method, path, body) => {
      // Arrange
      const owner = await signedInPsychologist(t, created)

      // Act
      const response = await owner.as(method, path).send(body)

      // Assert
      expect([response.status, response.body.message]).toEqual([403, SESSION_MESSAGES.noAccess])
    })

    it('AC-25 · every route is refused to a platform admin', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)

      // Act
      const responses = await Promise.all(ROUTES.map(([method, path, body]) => admin.as(method, path).send(body)))

      // Assert
      expect(responses.map((response) => response.status)).toEqual(ROUTES.map(() => 403))
    })

    it('AC-25 · every route asks to sign in', async () => {
      // Act
      const responses = await Promise.all(ROUTES.map(([method, path, body]) => request(t.app.getHttpServer())[method](path).send(body)))

      // Assert
      expect(responses.map(({ status, body }) => [status, body.message])).toEqual(ROUTES.map(() => [401, SESSION_MESSAGES.signInRequired]))
    })

    it('AC-26 · turned off and on again, everything is as it was', async () => {
      // Arrange
      const owner = await clinic()
      const room = (await owner.addRoom()).body
      const renter = (await owner.addRenter({ name: 'Caio Prates' })).body
      await owner.as('put', '/api/account/features').send({ seesPatients: true, subletsRooms: false }).expect(200)

      // Act
      await owner.as('put', '/api/account/features').send({ seesPatients: true, subletsRooms: true }).expect(200)

      // Assert
      expect((await owner.place()).body.place.name).toBe(PLACE.name)
      expect((await owner.rooms()).body.rooms).toEqual([room])
      expect((await owner.renters()).body.renters).toEqual([renter])
    })

    it('AC-27 · no log line carries the data of a renter', async () => {
      // Arrange
      const owner = await clinic()
      t.logger.lines.length = 0
      const renter = { name: 'Quitéria Zanotti', crp: '06/987654', phone: '11987651234', email: fakeEmail() }

      // Act
      const { id } = (await owner.addRenter(renter).expect(201)).body
      await owner.addRenter(renter).expect(409)
      await owner.addRenter({ ...renter, phone: '1' }).expect(400)
      await owner.changeRenter(id, renter).expect(200)
      await owner.renters().expect(200)

      // Assert
      const log = t.logger.lines.join('\n')
      for (const value of Object.values(renter)) expect(log).not.toContain(value)
    })
  })
})
