import { ACCOUNT_FEATURES_MESSAGES, SESSION_MESSAGES, SIGN_UP_MESSAGES } from '@favo/shared'
import type { AccountFeatures } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { platformAdmin, post, signIn } from './support/platform-admin'
import { memberToken, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, fakeCpf, fakeCrp, fakeEmail, TestApp } from './support/test-app'

const PASSWORD = `Aa1#${randomUUID()}`
const ONLY_PATIENTS = { seesPatients: true, subletsRooms: false }
const ONLY_ROOMS = { seesPatients: false, subletsRooms: true }
const BOTH = { seesPatients: true, subletsRooms: true }

// SPEC-032 · Choose how the account uses Favo (needs the database from docker-compose.yml)
describe('account features', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  function data(overrides: Record<string, unknown> = {}) {
    const email = fakeEmail()
    created.push(email)
    return { name: 'Rita Moraes', email, password: PASSWORD, acceptedTerms: true, features: ONLY_ROOMS, document: fakeCpf(), ...overrides }
  }

  function storedUser(email: string) {
    return t.prisma.user.findUnique({ where: { email }, include: { memberships: { include: { account: true } } } })
  }

  /** Signed in with an account that only sublets rooms, unless told otherwise. */
  async function signedUp(overrides: Record<string, unknown> = {}) {
    const input = data(overrides)
    await post(t, '/api/auth/sign-up', input).expect(201)
    await post(t, '/api/auth/confirm-email', { token: t.mail.lastLinkTo(input.email) }).expect(200)
    const session = await signIn(t, input.email, PASSWORD)
    return { ...session, email: input.email, document: input.document, setFeatures: (body: object) => session.as('put', '/api/account/features').send(body) }
  }

  const psychologist = () => signedInPsychologist(t, created)

  describe('sign-up', () => {
    it.each([
      ['patients', ONLY_PATIENTS],
      ['patients and rooms', BOTH],
    ])('AC-2 · with %s, the account has it and no document is kept', async (_, features: AccountFeatures) => {
      // Arrange
      const input = data({ features, crp: fakeCrp() })

      // Act
      const response = await post(t, '/api/auth/sign-up', input)

      // Assert
      expect(response.status).toBe(201)
      const user = await storedUser(input.email)
      expect(user?.crp).toBe((input as unknown as { crp: string }).crp)
      expect(user?.memberships[0].account).toMatchObject({ ...features, document: null })
    })

    it('AC-3 · who only sublets has the document and no CRP', async () => {
      // Arrange
      const input = data({ document: '529.982.247-25', crp: fakeCrp() })

      // Act
      const response = await post(t, '/api/auth/sign-up', input)

      // Assert
      expect(response.status).toBe(201)
      const user = await storedUser(input.email)
      expect(user).toMatchObject({ crp: null, crpKey: null })
      expect(user?.memberships[0].account).toMatchObject({ ...ONLY_ROOMS, document: '52998224725' })
    })

    it('AC-6 · keeps a CNPJ with letters in capitals and without symbols', async () => {
      // Arrange
      const input = data({ document: '12.abc.345/01de-35' })

      // Act
      const response = await post(t, '/api/auth/sign-up', input)

      // Assert
      expect(response.status).toBe(201)
      expect((await storedUser(input.email))?.memberships[0].account.document).toBe('12ABC34501DE35')
    })

    it.each([
      ['AC-5 · a CPF with a wrong digit', { document: '52998224726' }, { document: SIGN_UP_MESSAGES.document }],
      ['AC-5 · digits all equal', { document: '11111111111' }, { document: SIGN_UP_MESSAGES.document }],
      ['AC-5 · no document', { document: undefined }, { document: SIGN_UP_MESSAGES.document }],
      ['AC-7 · no feature', { features: { seesPatients: false, subletsRooms: false } }, { features: ACCOUNT_FEATURES_MESSAGES.none }],
      ['AC-7 · features left out', { features: undefined }, { features: ACCOUNT_FEATURES_MESSAGES.none }],
      ['AC-7 · patients without a CRP', { features: BOTH }, { crp: SIGN_UP_MESSAGES.crp }],
    ])('%s is refused and creates nothing', async (_, overrides, fields) => {
      // Arrange
      const input = data(overrides)

      // Act
      const response = await post(t, '/api/auth/sign-up', input)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual(fields)
      expect(await storedUser(input.email)).toBeNull()
    })

    it('AC-8 · a document another account has is accepted, without telling it', async () => {
      // Arrange
      const first = data()
      await post(t, '/api/auth/sign-up', first).expect(201)
      const second = data({ document: first.document })

      // Act
      const response = await post(t, '/api/auth/sign-up', second)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body.message.replace(second.email, '')).not.toMatch(/CPF|CNPJ|documento/i)
    })
  })

  describe('GET /api/auth/me and /api/account', () => {
    it('AC-9 · the session says what the account does', async () => {
      // Arrange
      const owner = await signedUp()

      // Act
      const response = await owner.as('get', '/api/auth/me')

      // Assert
      expect(response.body.account).toEqual({ id: expect.any(String), name: 'Rita Moraes', features: ONLY_ROOMS })
    })

    it('AC-18 · the account shows its document to its owner', async () => {
      // Arrange
      const owner = await signedUp()

      // Act
      const response = await owner.as('get', '/api/account')

      // Assert
      expect(response.body).toMatchObject({ crp: null, document: owner.document, features: ONLY_ROOMS })
    })
  })

  describe('PUT /api/account/features', () => {
    it('AC-13 · turns the rooms on', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.as('put', '/api/account/features').send(BOTH)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.features).toEqual(BOTH)
    })

    it('AC-14 · turning the patients off and on again keeps everything', async () => {
      // Arrange
      const owner = await psychologist()
      const appointmentId = (await owner.schedule({ date: '2027-02-10', time: '09:00' }).expect(201)).body.appointments[0].id
      await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
      await owner.as('put', '/api/account/features').send(ONLY_ROOMS).expect(200)

      // Act
      const response = await owner.as('put', '/api/account/features').send(ONLY_PATIENTS)

      // Assert
      expect(response.status).toBe(200)
      await owner.as('get', `/api/patients/${owner.patientId}`).expect(200)
      await owner.get(appointmentId).expect(200)
      await owner.anamnesis().expect(200)
    })

    it('AC-15 · none is refused and changes nothing', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.as('put', '/api/account/features').send({ seesPatients: false, subletsRooms: false })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ features: ACCOUNT_FEATURES_MESSAGES.none })
      expect((await owner.as('get', '/api/account')).body.features).toEqual(ONLY_PATIENTS)
    })

    it('AC-16 · with a valid CRP, who has none starts to see patients', async () => {
      // Arrange
      const owner = await signedUp()
      const crp = fakeCrp()

      // Act
      const response = await owner.setFeatures({ ...BOTH, crp })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ crp, features: BOTH })
      await owner.as('get', '/api/patients').expect(200)
    })

    it.each([undefined, 'abc', '99/123456', 7])('AC-16 · with the CRP %s it is refused', async (crp) => {
      // Arrange
      const owner = await signedUp()

      // Act
      const response = await owner.setFeatures({ ...BOTH, crp })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ crp: SIGN_UP_MESSAGES.crp })
      expect((await storedUser(owner.email))?.memberships[0].account).toMatchObject(ONLY_ROOMS)
    })

    it('AC-16 · a CRP already registered is refused and changes nothing', async () => {
      // Arrange
      const other = await psychologist()
      const { crp } = await t.prisma.user.findUniqueOrThrow({ where: { id: other.userId } })
      const owner = await signedUp()

      // Act
      const response = await owner.setFeatures({ ...BOTH, crp })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(SIGN_UP_MESSAGES.crpTaken)
      const stored = await storedUser(owner.email)
      expect(stored?.crp).toBeNull()
      expect(stored?.memberships[0].account).toMatchObject(ONLY_ROOMS)
    })

    it('AC-17 · who has a CRP does not change it here', async () => {
      // Arrange
      const owner = await psychologist()
      const before = (await owner.as('get', '/api/account')).body.crp

      // Act
      const response = await owner.as('put', '/api/account/features').send({ ...BOTH, crp: fakeCrp() })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.crp).toBe(before)
    })

    it('AC-19 · a member who is not the owner is refused', async () => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await t.prisma.membership.create({ data: { userId: colleague.userId, accountId: owner.accountId, role: 'member' } })

      // Act
      const response = await colleague.as('put', '/api/account/features').set('Authorization', `Bearer ${memberToken(t, owner, colleague)}`).send(BOTH)

      // Assert
      expect(response.status).toBe(403)
      expect(response.body.message).toBe(SESSION_MESSAGES.noAccess)
      expect(await t.prisma.account.findUnique({ where: { id: owner.accountId } })).toMatchObject(ONLY_PATIENTS)
    })

    it('AC-23 · a platform admin is refused', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)

      // Act
      const response = await admin.as('put', '/api/account/features').send(BOTH)

      // Assert
      expect([response.status, response.body.message]).toEqual([403, SESSION_MESSAGES.noAccess])
    })

    it('AC-23 · who is not signed in is refused', async () => {
      // Act
      const response = await request(t.app.getHttpServer()).put('/api/account/features').send(BOTH)

      // Assert
      expect([response.status, response.body.message]).toEqual([401, SESSION_MESSAGES.signInRequired])
    })

    it('AC-24 · the change of one account does not reach another', async () => {
      // Arrange
      const [owner, other] = [await psychologist(), await psychologist()]

      // Act
      await owner.as('put', '/api/account/features').send(BOTH).expect(200)

      // Assert
      expect((await other.as('get', '/api/account')).body.features).toEqual(ONLY_PATIENTS)
    })
  })

  describe('access', () => {
    const ID = randomUUID()

    it.each([
      ['get', '/api/patients'],
      ['post', '/api/patients'],
      ['get', '/api/appointments?from=2026-12-01&to=2026-12-31'],
      ['post', '/api/appointments'],
      ['get', '/api/billing/summary?from=2026-12-01&to=2026-12-31'],
      ['get', '/api/receipts?from=2026-12-01&to=2026-12-31'],
      ['get', `/api/patients/${ID}/anamnesis`],
      ['get', `/api/patients/${ID}/progress-notes`],
      ['get', `/api/patients/${ID}/care`],
      ['get', `/api/patients/${ID}/documents`],
      ['get', '/api/schedule-blocks?from=2026-12-01&to=2026-12-31'],
      ['get', '/api/schedule-settings'],
      ['get', '/api/reminders/declined'],
      ['get', '/api/account/fiscal-data'],
      ['get', '/api/home'],
    ] as const)('AC-20 · without patients, %s %s is refused, even with an older token', async (method, path) => {
      // Arrange
      const owner = await psychologist()
      await owner.as('put', '/api/account/features').send(ONLY_ROOMS).expect(200)

      // Act
      const response = await owner.as(method, path).send(method === 'post' ? {} : undefined)

      // Assert
      expect([response.status, response.body.message]).toEqual([403, SESSION_MESSAGES.noAccess])
    })

    it.each(['/api/account', '/api/support-tickets'])('AC-22 · %s works for who only sublets', async (path) => {
      // Arrange
      const owner = await signedUp()

      // Act
      const response = await owner.as('get', path)

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-25 · the platform admin does not see the document, and no log line has it', async () => {
      // Arrange
      t.logger.lines.length = 0
      const owner = await signedUp({ name: `Espaço ${randomUUID().slice(0, 8)}` })
      const admin = await platformAdmin(t, created)
      const { name } = (await owner.as('get', '/api/account')).body

      // Act
      const response = await admin.as('get', '/api/platform-admin/accounts').query({ search: name })

      // Assert
      expect(response.body.total).toBe(1)
      expect(response.text).not.toContain(owner.document)
      expect(t.logger.lines.join('\n')).not.toContain(owner.document)
    })

    it('AC-25 · no log line has the CRP sent with the change, accepted or refused', async () => {
      // Arrange
      const [owner, other] = [await signedUp(), await signedUp()]
      const crp = fakeCrp()
      t.logger.lines.length = 0

      // Act
      await owner.setFeatures({ ...BOTH, crp }).expect(200)
      await other.setFeatures({ ...BOTH, crp }).expect(409)

      // Assert
      expect(t.logger.lines.join('\n')).not.toContain(crp)
    })
  })
})
