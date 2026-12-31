import { addDays, saoPauloInstant, todayInSaoPaulo } from '@favo/shared'
import { scheduledIds, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
const day = (days: number) => addDays(TODAY, days)
const at = (date: string, time: string) => saoPauloInstant(date, time).toISOString()

// SPEC-022 · The first and the next session in the record of a patient (needs the database from docker-compose.yml)
describe('sessions in the record of a patient', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  async function psychologist() {
    const owner = await signedInPsychologist(t, created)
    return {
      ...owner,
      record: (id = owner.patientId) => owner.as('get', `/api/patients/${id}`),
      session: async (date: string, patientId = owner.patientId) =>
        (await scheduledIds(owner, { date, time: '10:00', patientId, allowOverlap: true }))[0],
    }
  }

  it('AC-15 · the first session is the oldest held, not a cancelled one nor one of another patient', async () => {
    // Arrange
    const owner = await psychologist()
    const other = await owner.addPatient('Pedro Reis')
    await owner.session(day(-40), other)
    const cancelled = await owner.session(day(-30))
    await owner.cancel(cancelled, { scope: 'this' }).expect(200)
    await owner.session(day(-10))
    await owner.session(day(-20))

    // Act
    const response = await owner.record()

    // Assert
    expect(response.body.firstAppointmentAt).toBe(at(day(-20), '10:00'))
  })

  it('AC-18 · the next session is the closest one scheduled that has not started', async () => {
    // Arrange
    const owner = await psychologist()
    await owner.session(day(-1))
    const cancelled = await owner.session(day(2))
    await owner.cancel(cancelled, { scope: 'this' }).expect(200)
    await owner.session(day(9))
    const next = await owner.session(day(5))

    // Act
    const response = await owner.record()

    // Assert
    expect(response.body.nextAppointment).toEqual({ id: next, start: at(day(5), '10:00') })
  })

  it('AC-15, AC-18 · a patient without sessions has neither, and a future one is not the first', async () => {
    // Arrange
    const owner = await psychologist()
    const without = await owner.addPatient('Pedro Reis')
    await owner.session(day(3))

    // Act
    const [empty, onlyNext] = await Promise.all([owner.record(without), owner.record()])

    // Assert
    expect(empty.body).toMatchObject({ firstAppointmentAt: null, nextAppointment: null })
    expect(onlyNext.body.firstAppointmentAt).toBeNull()
  })

  it('AC-18 · the answers of an edition and of a change of status have them too', async () => {
    // Arrange
    const owner = await psychologist()
    const next = await owner.session(day(3))
    const data = { name: 'Maria Oliveira', birthDate: '1990-05-20', phone: '11912345678' }

    // Act
    const edited = await owner.as('put', `/api/patients/${owner.patientId}`).send(data)
    const deactivated = await owner.deactivate(owner.patientId)

    // Assert
    const expected = { id: next, start: at(day(3), '10:00') }
    expect([edited.body.nextAppointment, deactivated.body.nextAppointment]).toEqual([expected, expected])
  })

  it('AC-29 · a patient of another account answers 404, without any session', async () => {
    // Arrange
    const owner = await psychologist()
    const other = await psychologist()
    await owner.session(day(3))

    // Act
    const response = await other.record(owner.patientId)

    // Assert
    expect(response.status).toBe(404)
    expect(response.body).not.toHaveProperty('nextAppointment')
  })
})
