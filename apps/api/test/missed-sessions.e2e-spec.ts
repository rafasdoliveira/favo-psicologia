import { addDays, APPOINTMENT_MESSAGES, MISSED_MESSAGES, PAYMENT_MESSAGES, PROGRESS_NOTE_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { careOf, missed, undoMissed } from './support/care'
import { platformAdmin } from './support/platform-admin'
import { type Psychologist, scheduledIds, signedInPsychologist, storedAppointments } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
const daysAgo = (days: number) => addDays(TODAY, -days)

// SPEC-025 · The sessions a patient missed (needs the database from docker-compose.yml)
describe('missed sessions', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  const psychologist = () => signedInPsychologist(t, created)

  async function session(owner: Psychologist, changes: object = {}) {
    const [id] = await scheduledIds(owner, { date: daysAgo(2), time: '09:00', fee: '180.00', allowOverlap: true, ...changes })
    return id
  }

  const NOT_CHARGED = { notified: true, charge: false }
  const due = async (owner: Psychologist) => (await owner.summary({ patientId: owner.patientId }).expect(200)).body.due as string

  it('AC-11 · without notice and charged, the fee stays pending', async () => {
    // Arrange
    const owner = await psychologist()
    const id = await session(owner)

    // Act
    const response = await missed(owner, id)

    // Assert
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ id, status: 'scheduled', missed: 'unnotified', fee: '180.00', paymentStatus: 'pending' })
    expect(await due(owner)).toBe('180.00')
    expect((await careOf(owner).get()).body.missed).toEqual([{ appointmentId: id, start: response.body.start, notified: false, charged: true }])
  })

  it('AC-12 · with notice and not charged, it leaves what is owed', async () => {
    // Arrange
    const owner = await psychologist()
    const id = await session(owner)

    // Act
    const response = await missed(owner, id, NOT_CHARGED)

    // Assert
    expect(response.body).toMatchObject({ missed: 'notified', fee: '0.00' })
    expect(await due(owner)).toBe('0.00')
    expect((await careOf(owner).get()).body.missed).toMatchObject([{ notified: true, charged: false }])
  })

  it.each([
    ['charged', { notified: false, charge: true }, '180.00'],
    ['not charged', NOT_CHARGED, '180.00'],
    ['not charged, without a fee informed', NOT_CHARGED, null],
  ])('AC-13 · undoing one %s gives the session back as it was', async (_, body, fee) => {
    // Arrange
    const owner = await psychologist()
    const id = await session(owner, { fee })
    await missed(owner, id, body).expect(200)

    // Act
    const response = await undoMissed(owner, id)

    // Assert
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ missed: null, fee, status: 'scheduled' })
    expect((await careOf(owner).get()).body.missed).toEqual([])
  })

  it('AC-13 · undoing keeps a fee she gave after the miss', async () => {
    // Arrange
    const owner = await psychologist()
    const id = await session(owner)
    await missed(owner, id, NOT_CHARGED).expect(200)
    await owner.setFee(id, { fee: '90.00', scope: 'this' }).expect(200)

    // Act
    const response = await undoMissed(owner, id)

    // Assert
    expect(response.body).toMatchObject({ missed: null, fee: '90.00' })
  })

  it('AC-14 · refuses a cancelled session', async () => {
    // Arrange
    const owner = await psychologist()
    const id = await session(owner)
    await owner.cancel(id, { scope: 'this' }).expect(200)

    // Act
    const response = await missed(owner, id)

    // Assert
    expect([response.status, response.body.message]).toEqual([409, APPOINTMENT_MESSAGES.alreadyCancelled])
  })

  it('AC-14 · refuses a session that did not start', async () => {
    // Arrange
    const owner = await psychologist()
    const id = await session(owner, { date: addDays(TODAY, 1) })

    // Act
    const response = await missed(owner, id)

    // Assert
    expect([response.status, response.body.message]).toEqual([409, MISSED_MESSAGES.notStarted])
  })

  it('AC-14 · refuses a session with a progress note', async () => {
    // Arrange
    const owner = await psychologist()
    await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
    const id = await session(owner)
    await owner.writeNote({ id: randomUUID(), date: daysAgo(2), time: '09:00', text: 'Sessão.', appointmentId: id }).expect(201)

    // Act
    const response = await missed(owner, id)

    // Assert
    expect([response.status, response.body.message]).toEqual([409, PROGRESS_NOTE_MESSAGES.appointmentTaken])
  })

  it('AC-14 · refuses to take the charge out of a paid session, and accepts it charged', async () => {
    // Arrange
    const owner = await psychologist()
    const id = await session(owner)
    await owner.pay(id, { paidOn: TODAY }).expect(200)

    // Act
    const refused = await missed(owner, id, NOT_CHARGED)

    // Assert
    expect([refused.status, refused.body.message]).toEqual([409, PAYMENT_MESSAGES.undoToChangeFee])
    expect((await storedAppointments(t, [id]))[0]).toMatchObject({ missed: null })
    await missed(owner, id).expect(200)
  })

  it('AC-14 · refuses a body without the choice', async () => {
    // Arrange
    const owner = await psychologist()

    // Act
    const response = await missed(owner, await session(owner), {})

    // Assert
    expect(response.status).toBe(400)
  })

  it('AC-15 · a missed session is neither rescheduled nor cancelled', async () => {
    // Arrange
    const owner = await psychologist()
    const id = await session(owner)
    const { revision } = (await missed(owner, id).expect(200)).body as { revision: number }
    const change = { date: TODAY, time: '10:00', durationMinutes: 50, type: 'session', notes: null, scope: 'this', revision }

    // Act
    const responses = [await owner.change(id, change), await owner.cancel(id, { scope: 'this' })]

    // Assert
    expect(responses.map(({ status, body }) => [status, body.message])).toEqual(Array(2).fill([409, MISSED_MESSAGES.undoFirst]))
  })

  it('AC-15 · a change of the series leaves the missed ones as they are', async () => {
    // Arrange
    const owner = await psychologist()
    const ids = await scheduledIds(owner, { date: daysAgo(3), time: '09:00', repeat: { frequency: 'daily', count: 3 } })
    await missed(owner, ids[1]).expect(200)

    // Act
    const response = await owner.cancel(ids[0], { scope: 'following' })

    // Assert
    expect(response.body.changed).toBe(2)
    expect((await storedAppointments(t, ids)).map(({ status }) => status)).toEqual(['cancelled', 'scheduled', 'cancelled'])
  })

  it('AC-15 · is not offered to a progress note nor waited for in the start page', async () => {
    // Arrange
    const owner = await psychologist()
    await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
    const id = await session(owner)
    await missed(owner, id).expect(200)

    // Act
    const [linkable, home, written] = [
      await owner.linkableAppointments(),
      await owner.as('get', '/api/home'),
      await owner.writeNote({ id: randomUUID(), date: daysAgo(2), time: '09:00', text: 'Sessão.', appointmentId: id }),
    ]

    // Assert
    expect(linkable.body.appointments).toEqual([])
    expect(home.body.notes).toEqual({ total: 0, first: [] })
    expect(written.status).toBe(400)
  })

  it('AC-23 · another account gets 404, the platform admin 403 and no token 401', async () => {
    // Arrange
    const [owner, stranger, admin] = [await psychologist(), await psychologist(), await platformAdmin(t, created)]
    const id = await session(owner)
    const path = `/api/appointments/${id}/missed`

    // Act
    const statuses = [
      (await missed(stranger, id)).status,
      (await undoMissed(stranger, id)).status,
      (await missed(stranger, 'abc')).status,
      (await admin.as('put', path).send({ notified: false, charge: true })).status,
      (await admin.as('delete', path)).status,
      (await request(t.app.getHttpServer()).put(path)).status,
    ]

    // Assert
    expect(statuses).toEqual([404, 404, 404, 403, 403, 401])
    expect((await storedAppointments(t, [id]))[0].missed).toBeNull()
  })
})
