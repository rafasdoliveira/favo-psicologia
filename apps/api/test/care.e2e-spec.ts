import { addDays, APPOINTMENT_MESSAGES, AUTH_MESSAGES, CARE_MESSAGES, PATIENT_MESSAGES, PROGRESS_NOTE_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { Care } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { careOf, closing, contract, goals, missed, referral } from './support/care'
import { platformAdmin } from './support/platform-admin'
import { memberToken, type Psychologist, scheduledIds, signedInPsychologist, storedAppointments } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
const daysAgo = (days: number) => addDays(TODAY, -days)

// SPEC-025 · Follow the care from the contract to the closing (needs the database from docker-compose.yml)
describe('care of a patient', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  const psychologist = (name?: string) => signedInPsychologist(t, created, name)

  async function session(owner: Psychologist, days: number, changes: object = {}) {
    const [id] = await scheduledIds(owner, { date: daysAgo(days), time: '09:00', allowOverlap: true, ...changes })
    return id
  }

  const read = async (owner: Psychologist) => (await careOf(owner).get().expect(200)).body as Care

  describe('contract and goals', () => {
    it('AC-1 · a new patient has nothing of the care', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await careOf(owner).get()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        active: true,
        firstSession: null,
        contracts: [],
        goals: [],
        referrals: [],
        closings: [],
        missed: [],
        withoutNote: { total: 0, latest: null },
        due: { amount: '0.00', appointments: 0 },
      })
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-2 · stores the first version of the contract', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await careOf(owner).contract({ fee: '180' })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ ...contract(), version: 1, savedAt: expect.any(String) })
      expect((await read(owner)).contracts).toEqual([response.body])
    })

    it('AC-3 · stores the demand and the goals, with or without a date to review', async () => {
      // Arrange
      const owner = await psychologist()
      const reviewOn = addDays(TODAY, 180)

      // Act
      const response = await careOf(owner).goals({ reviewOn })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ ...goals(), version: 1, reviewOn, savedAt: expect.any(String) })
    })

    it.each([
      ['a contract without a fee', 'contract', { fee: null }, 'fee', 'Informe um valor de R$ 0,00 a R$ 99.999,99.'],
      ['a contract with an unreal date', 'contract', { date: '2026-02-30' }, 'date', CARE_MESSAGES.date],
      ['a contract of tomorrow', 'contract', { date: addDays(TODAY, 1) }, 'date', CARE_MESSAGES.date],
      ['a frequency that does not exist', 'contract', { frequency: 'hourly' }, 'frequency', CARE_MESSAGES.choice],
      ['goals without the demand', 'goals', { demand: '  ' }, 'demand', CARE_MESSAGES.demand],
      ['goals without the goals', 'goals', { goals: '' }, 'goals', CARE_MESSAGES.goals],
      ['an unreal date to review', 'goals', { reviewOn: '2027-13-01' }, 'reviewOn', CARE_MESSAGES.reviewOn],
    ] as const)('AC-4 · refuses %s', async (_, route, changes, field, message) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await careOf(owner)[route](changes)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { [field]: message } })
      expect(await t.prisma.careRecord.count({ where: { patientId: owner.patientId } })).toBe(0)
    })

    it('AC-6 · a new version leaves the earlier one as it was', async () => {
      // Arrange
      const owner = await psychologist()
      const care = careOf(owner)
      const first = await care.contract().expect(201)
      const firstGoals = await care.goals().expect(201)

      // Act
      await care.contract({ version: 1, fee: '200.00' }).expect(201)
      await care.goals({ version: 1, goals: 'Viajar sozinha.' }).expect(201)

      // Assert
      const { contracts, goals: versions } = await read(owner)
      expect(contracts).toEqual([first.body, expect.objectContaining({ version: 2, fee: '200.00' })])
      expect(versions).toEqual([firstGoals.body, expect.objectContaining({ version: 2, goals: 'Viajar sozinha.' })])
    })

    it.each(['contract', 'goals'] as const)('AC-7 · refuses the same %s again', async (route) => {
      // Arrange
      const owner = await psychologist()
      await careOf(owner)[route]().expect(201)

      // Act
      const response = await careOf(owner)[route]({ version: 1 })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.message).toBe(CARE_MESSAGES.unchanged)
      expect((await read(owner))[route === 'contract' ? 'contracts' : 'goals']).toHaveLength(1)
    })

    it('AC-8 · refuses a version read before another was saved', async () => {
      // Arrange
      const owner = await psychologist()
      await careOf(owner).contract().expect(201)

      // Act
      const response = await careOf(owner).contract({ fee: '200.00' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(CARE_MESSAGES.outdated)
    })

    it('AC-8 · of two first versions at the same time only one is stored', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const responses = await Promise.all([careOf(owner).goals(), careOf(owner).goals({ goals: 'Outro objetivo.' })])

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409])
      expect((await read(owner)).goals).toHaveLength(1)
    })
  })

  describe('sessions', () => {
    it('AC-5 · gives the first session done, not a cancelled, missed or future one', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.cancel(await session(owner, 20), { scope: 'this' }).expect(200)
      await missed(owner, await session(owner, 15)).expect(200)
      await session(owner, 10)
      await session(owner, 5)
      await session(owner, -5)

      // Act
      const care = await read(owner)

      // Assert
      expect(care.firstSession).toBe(new Date(`${daysAgo(10)}T12:00:00Z`).toISOString())
    })

    it('AC-9 · counts the sessions without a note and gives the most recent', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
      await session(owner, 10)
      const latest = await session(owner, 5)
      const noted = await session(owner, 3)
      await owner.writeNote({ id: randomUUID(), date: daysAgo(3), time: '09:00', text: 'Sessão.', appointmentId: noted }).expect(201)
      await missed(owner, await session(owner, 2)).expect(200)
      await session(owner, -1)

      // Act
      const care = await read(owner)

      // Assert
      expect(care.withoutNote).toEqual({ total: 2, latest: { appointmentId: latest, start: new Date(`${daysAgo(5)}T12:00:00Z`).toISOString() } })
    })

    it('AC-17 · gives what is pending of the sessions already started', async () => {
      // Arrange
      const owner = await psychologist()
      await session(owner, 5, { fee: '180.00' })
      await session(owner, 4, { fee: '180.00' })
      await owner.pay(await session(owner, 3, { fee: '180.00' }), { paidOn: TODAY }).expect(200)
      await session(owner, -3, { fee: '180.00' })

      // Act
      const care = await read(owner)

      // Assert
      expect(care.due).toEqual({ amount: '360.00', appointments: 2 })
    })
  })

  describe('referral', () => {
    it('AC-16 · stores it', async () => {
      // Arrange
      const owner = await psychologist()
      const sent = referral({ professional: 'Dra. Rute', continues: false })

      // Act
      const response = await careOf(owner).refer(sent)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ ...sent, savedAt: expect.any(String) })
      expect((await read(owner)).referrals).toEqual([response.body])
    })

    it('AC-16 · the same one sent twice is stored once', async () => {
      // Arrange
      const owner = await psychologist()
      const sent = referral()
      await careOf(owner).refer(sent).expect(201)

      // Act
      const response = await careOf(owner).refer(sent)

      // Assert
      expect(response.status).toBe(200)
      expect((await read(owner)).referrals).toHaveLength(1)
    })

    it('AC-16 · refuses another one with the id of a stored one, whoever stored it', async () => {
      // Arrange
      const [owner, other] = [await psychologist(), await psychologist()]
      const sent = referral()
      await careOf(other).refer(sent).expect(201)

      // Act
      const response = await careOf(owner).refer(sent)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: CARE_MESSAGES.alreadySaved })
    })

    it.each([
      ['without a reason', { reason: ' ' }, { reason: CARE_MESSAGES.referralReason }],
      ['of tomorrow', { date: addDays(TODAY, 1) }, { date: CARE_MESSAGES.date }],
    ])('AC-16 · refuses one %s', async (_, changes, fields) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await careOf(owner).refer(changes)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual(fields)
    })
  })

  describe('closing and resuming', () => {
    it('AC-18 · closes, makes the patient inactive and cancels only the sessions to come', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = [await session(owner, 5), await session(owner, -5), await session(owner, -12)]
      const ofOther = await session(owner, -5, { patientId: await owner.addPatient('Pedro Reis') })

      // Act
      const response = await careOf(owner).close()

      // Assert
      expect(response.status).toBe(201)
      expect(response.body.active).toBe(false)
      expect(response.body.closings).toEqual([{ reason: 'goals_reached', date: TODAY, summary: closing().summary, savedAt: expect.any(String), resumedAt: null }])
      expect((await owner.as('get', `/api/patients/${owner.patientId}`)).body.active).toBe(false)
      expect((await storedAppointments(t, [...ids, ofOther])).map(({ status }) => status)).toEqual(['scheduled', 'cancelled', 'cancelled', 'scheduled'])
    })

    it('AC-18 · keeps the sessions to come when not asked to cancel them', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await session(owner, -5)

      // Act
      await careOf(owner).close({ cancelUpcoming: false }).expect(201)

      // Assert
      expect((await storedAppointments(t, [id]))[0].status).toBe('scheduled')
    })

    it('AC-18 · when the sessions cannot be cancelled, nothing of the closing stays', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await session(owner, -5)
      const transaction = t.prisma.$transaction.bind(t.prisma) as (work: (tx: object) => Promise<unknown>) => Promise<unknown>
      const failing = jest.spyOn(t.prisma, '$transaction').mockImplementationOnce(((work: (tx: object) => Promise<unknown>) =>
        transaction((tx) =>
          work(new Proxy(tx, { get: (target, key) => (key === 'appointment' ? { updateMany: () => Promise.reject(new Error('down')) } : Reflect.get(target, key)) })),
        )) as never)

      // Act
      const response = await careOf(owner).close()

      // Assert
      failing.mockRestore()
      expect(response.status).toBe(500)
      expect(await read(owner)).toMatchObject({ active: true, closings: [] })
      expect((await storedAppointments(t, [id]))[0].status).toBe('scheduled')
    })

    it.each([
      ['a reason', { reason: '' }, { reason: CARE_MESSAGES.choice }],
      ['a summary', { summary: '' }, { summary: CARE_MESSAGES.summary }],
      ['a valid date', { date: '' }, { date: CARE_MESSAGES.date }],
    ])('AC-18 · without %s nothing changes', async (_, changes, fields) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await careOf(owner).close(changes)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual(fields)
      expect(await read(owner)).toMatchObject({ active: true, closings: [] })
    })

    it.each(['contract', 'goals', 'refer', 'close'] as const)('AC-19 · a closed care refuses %s', async (route) => {
      // Arrange
      const owner = await psychologist()
      await careOf(owner).close().expect(201)

      // Act
      const response = await careOf(owner)[route]()

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(CARE_MESSAGES.closed)
      expect(await read(owner)).toMatchObject({ contracts: [], goals: [], referrals: [], closings: [{ reason: 'goals_reached' }] })
    })

    it('AC-20 · resumes with the history, and can be closed again', async () => {
      // Arrange
      const owner = await psychologist()
      await careOf(owner).goals().expect(201)
      await careOf(owner).close().expect(201)

      // Act
      const response = await careOf(owner).resume()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ active: true, goals: [{ version: 1 }], closings: [{ resumedAt: expect.any(String) }] })
      expect((await careOf(owner).close().expect(201)).body.closings).toHaveLength(2)
    })

    it('AC-20 · makes active a patient made inactive without a closing', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.deactivate(owner.patientId).expect(200)

      // Act
      const response = await careOf(owner).resume()

      // Assert
      expect(response.body).toMatchObject({ active: true, closings: [] })
    })
  })

  describe('start page', () => {
    const reviews = async (owner: Psychologist) => (await owner.as('get', '/api/home').expect(200)).body.reviews as unknown

    it('AC-22 · lists the patients whose goals reached the date to review', async () => {
      // Arrange
      const owner = await psychologist('Marina Duarte')
      const other = await owner.addPatient('Pedro Reis')
      await careOf(owner).goals({ reviewOn: TODAY }).expect(201)
      await careOf(owner, other).goals({ reviewOn: addDays(TODAY, 1) }).expect(201)

      // Act
      const found = await reviews(owner)

      // Assert
      expect(found).toEqual({ total: 1, first: [{ patientId: owner.patientId, patientName: 'Marina Duarte', reviewOn: TODAY }] })
    })

    it('AC-22 · leaves out an earlier version and a closed care', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await owner.addPatient('Pedro Reis')
      await careOf(owner).goals({ reviewOn: daysAgo(1) }).expect(201)
      await careOf(owner).goals({ version: 1, goals: 'Outro.', reviewOn: addDays(TODAY, 90) }).expect(201)
      await careOf(owner, other).goals({ reviewOn: daysAgo(1) }).expect(201)
      await careOf(owner, other).close().expect(201)

      // Act
      const found = await reviews(owner)

      // Assert
      expect(found).toEqual({ total: 0, first: [] })
    })
  })

  describe('access', () => {
    const ROUTES = [
      ['get', '', {}],
      ['post', '/contracts', contract()],
      ['post', '/goals', goals()],
      ['post', '/referrals', referral()],
      ['post', '/closing', closing()],
      ['post', '/resumption', {}],
    ] as const

    const call = (token: string, method: 'get' | 'post', patientId: string, path: string, body: object) =>
      request(t.app.getHttpServer())[method](`/api/patients/${patientId}/care${path}`).set('Authorization', `Bearer ${token}`).send(body)

    it.each(ROUTES)('AC-23 · %s %s · another account, an unknown and a malformed id answer 404', async (method, path, body) => {
      // Arrange
      const [owner, stranger] = [await psychologist(), await psychologist()]

      // Act
      const responses = await Promise.all(
        [owner.patientId, randomUUID(), 'abc'].map((id) => stranger.as(method, `/api/patients/${id}/care${path}`).send(body)),
      )

      // Assert
      expect(responses.map(({ status, body: answer }) => [status, answer])).toEqual(Array(3).fill([404, { message: PATIENT_MESSAGES.notFound }]))
      expect(await t.prisma.careRecord.count({ where: { patientId: owner.patientId } })).toBe(0)
    })

    it.each(ROUTES)('AC-23 · %s %s · a colleague of the account is refused', async (method, path, body) => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await careOf(owner).goals().expect(201)

      // Act
      const response = await call(memberToken(t, owner, colleague), method, owner.patientId, path, body)

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: CARE_MESSAGES.notYours })
      expect(await read(owner)).toMatchObject({ active: true, contracts: [], referrals: [], closings: [] })
    })

    it('AC-23 · a colleague is refused by the anamnesis alone', async () => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)

      // Act
      const response = await call(memberToken(t, owner, colleague), 'post', owner.patientId, '/goals', goals())

      // Assert
      expect(response.status).toBe(403)
    })

    it('AC-23 · resuming writes nothing, so it does not make the record of who resumed', async () => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await call(memberToken(t, owner, colleague), 'post', owner.patientId, '/resumption', {}).expect(200)

      // Act
      const response = await careOf(owner).goals()

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-23 · a colleague is refused in the progress notes by the care alone', async () => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await careOf(owner).goals().expect(201)

      // Act
      const response = await request(t.app.getHttpServer())
        .get(`/api/patients/${owner.patientId}/progress-notes`)
        .set('Authorization', `Bearer ${memberToken(t, owner, colleague)}`)

      // Assert
      expect([response.status, response.body]).toEqual([403, { message: PROGRESS_NOTE_MESSAGES.notYours }])
    })

    it('AC-23 · a colleague is not asked for the notes of who has the care of another', async () => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await session(owner, 2)
      await careOf(owner).goals().expect(201)

      // Act
      const response = await request(t.app.getHttpServer()).get('/api/home').set('Authorization', `Bearer ${memberToken(t, owner, colleague)}`)

      // Assert
      expect(response.body.notes).toEqual({ total: 0, first: [] })
    })

    it('AC-23 · a colleague cannot start the anamnesis of who has the care of another', async () => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await careOf(owner).goals().expect(201)

      // Act
      const response = await request(t.app.getHttpServer())
        .put(`/api/patients/${owner.patientId}/anamnesis`)
        .set('Authorization', `Bearer ${memberToken(t, owner, colleague)}`)
        .send({ revision: 0, answers: {} })

      // Assert
      expect(response.status).toBe(403)
      expect(await t.prisma.anamnesis.count({ where: { patientId: owner.patientId } })).toBe(0)
    })

    it.each(ROUTES)('AC-23 · %s %s · the platform admin is refused', async (method, path, body) => {
      // Arrange
      const owner = await psychologist()
      const admin = await platformAdmin(t, created)

      // Act
      const response = await admin.as(method, `/api/patients/${owner.patientId}/care${path}`).send(body)

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.noAccess })
    })

    it.each(ROUTES)('AC-23 · %s %s · without an access token answers 401', async (method, path) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](`/api/patients/${randomUUID()}/care${path}`)

      // Assert
      expect(response.status).toBe(401)
    })

    it.each(['put', 'patch', 'delete'] as const)('AC-24 · %s does not exist for what was written', async (method) => {
      // Arrange
      const owner = await psychologist()
      await careOf(owner).contract().expect(201)
      const { id } = (await careOf(owner).refer().expect(201)).body as { id: string }
      const before = await read(owner)

      // Act
      const responses = await Promise.all(
        ['', '/contracts', '/contracts/1', '/goals', `/referrals/${id}`, '/closing'].map((path) =>
          owner.as(method, `/api/patients/${owner.patientId}/care${path}`).send(contract()),
        ),
      )

      // Assert
      expect(responses.map(({ status }) => status)).toEqual(Array(6).fill(404))
      expect(await read(owner)).toEqual(before)
    })

    it('AC-25 · neither the log nor an error carries what was written', async () => {
      // Arrange
      const owner = await psychologist('Nome Sigiloso')
      const secret = 'Conteúdo muito sigiloso'
      t.logger.lines.length = 0

      // Act
      const responses = [
        await careOf(owner).goals({ demand: secret, goals: secret }),
        await careOf(owner).goals({ demand: secret, goals: secret }),
        await careOf(owner).goals({ version: 1, demand: secret, goals: secret }),
        await careOf(owner).refer({ reason: secret, area: secret }),
        await careOf(owner).close({ summary: secret, date: secret }),
      ]

      // Assert
      expect(responses.map(({ status }) => status)).toEqual([201, 409, 400, 400, 400])
      expect(JSON.stringify(responses.slice(1).map(({ body }) => body as unknown))).not.toContain('sigiloso')
      expect(t.logger.lines.join('\n')).not.toMatch(/sigiloso/i)
    })
  })

  it('AC-19 · a closed patient cannot be scheduled', async () => {
    // Arrange
    const owner = await psychologist()
    await careOf(owner).close().expect(201)

    // Act
    const response = await owner.schedule({ date: addDays(TODAY, 1), time: '09:00' })

    // Assert
    expect(response.status).toBe(400)
    expect(response.body.fields).toEqual({ patientId: APPOINTMENT_MESSAGES.patient })
  })
})
