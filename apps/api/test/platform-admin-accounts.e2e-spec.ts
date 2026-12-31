import { PLATFORM_ADMIN_MESSAGES, saoPauloInstant, saoPauloParts, searchKey, SESSION_MESSAGES } from '@favo/shared'
import type { AccountSummary } from '@favo/shared'
import { JwtService } from '@nestjs/jwt'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { ACCESS_TOKEN_TYPE } from '../src/auth/session.service'
import { createPassword, type PlatformAdmin, platformAdmin, post, runFromGuide, signIn } from './support/platform-admin'
import { type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, fakeCrp, fakeEmail, TestApp } from './support/test-app'

const NO_ACCESS = { message: 'Você não tem acesso a esta área.' }
const SIGN_IN_REQUIRED = { message: 'Entre para continuar.' }
/** What SPEC-017 (AC-4) added to the contract of an account: only the counts and the last access. */
const USE_FIELDS = { patients: expect.any(Number), lastAccessAt: expect.any(String), appointmentsThisMonth: expect.any(Number) }

// Besides starting the API, the setup creates an admin, with two slow password hashes; the other files run at the same time
const SETUP_TIMEOUT = 30_000

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
interface RouterLayer {
  route?: { path: string; methods: Record<string, boolean> }
}

function routesOf(t: TestApp) {
  const { router } = t.app.getHttpAdapter().getInstance() as { router: { stack: RouterLayer[] } }
  return router.stack.flatMap(({ route }) => (route ? Object.keys(route.methods).map((method) => [method as Method, route.path] as const) : []))
}

// SPEC-014 · Sign in as the platform admin and manage the accounts (needs the database from docker-compose.yml)
describe('platform admin and accounts', () => {
  let t: TestApp
  let admin: PlatformAdmin
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
    admin = await platformAdmin(t, created)
  }, SETUP_TIMEOUT)

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  async function psychologist() {
    const owner = await signedInPsychologist(t, created)
    return { ...owner, email: created.at(-1)! }
  }

  /** With a password known to the test, to sign in again. */
  async function withPassword(owner: Psychologist & { email: string }) {
    const password = `Aa1#${randomUUID()}`
    await createPassword(t, owner.email, password)
    return { password, session: await signIn(t, owner.email, password) }
  }

  const account = (id: string) => t.prisma.account.findUniqueOrThrow({ where: { id } })
  const refresh = (cookie: string) => post(t, '/api/auth/refresh', {}).set('Cookie', cookie)

  describe('getting in', () => {
    it('AC-1 · the sign-in answers an admin without an account', () => {
      // Assert
      expect(admin.user).toEqual({ id: admin.userId, name: 'Rita Alves', email: admin.email, platformAdmin: true, account: null })
    })

    it('AC-1 · the refresh answers the same', async () => {
      // Arrange
      const { cookie, user } = await signIn(t, admin.email, admin.password)

      // Act
      const response = await refresh(cookie)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.user).toEqual(user)
    })

    it('AC-1 · /me answers the same', async () => {
      // Act
      const response = await admin.as('get', '/api/auth/me')

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual(admin.user)
    })

    it.each([
      ['any password', 'Qualquer#2026'],
      // Written in the code, to make the answer take as long as for a wrong password
      ['the reference password of SessionService', 'senha-de-referencia-que-nunca-confere'],
    ])('AC-2 · an admin without a password cannot sign in with %s', async (_, password) => {
      // Arrange
      const email = fakeEmail()
      created.push(email)
      await runFromGuide(t, 'INSERT', email)

      // Act
      const response = await post(t, '/api/auth/sign-in', { email, password })

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.wrongCredentials })
    })

    it('AC-2 · the link of "Esqueci minha senha" creates the password and confirms the e-mail', async () => {
      // Arrange
      const email = fakeEmail()
      created.push(email)
      await runFromGuide(t, 'INSERT', email.toUpperCase())

      // Act
      await createPassword(t, email, 'Segura#2026')

      // Assert
      const stored = await t.prisma.user.findUniqueOrThrow({ where: { email }, include: { memberships: true } })
      expect(stored).toMatchObject({ platformAdmin: true, crp: null, crpKey: null, memberships: [], emailConfirmedAt: expect.any(Date) })
      expect(stored.passwordHash).toMatch(/^\$argon2id\$/)
    })

    it('AC-3 · the database refuses an admin with an e-mail already in use', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const inserting = runFromGuide(t, 'INSERT', owner.email)

      // Assert
      await expect(inserting).rejects.toThrow()
      expect(await t.prisma.user.findUnique({ where: { email: owner.email } })).toMatchObject({ name: 'Ana Souza', platformAdmin: false })
    })

    it.each([
      ['crp', /users_crp_with_its_key/],
      ['crpKey', /users_crp_with_its_key/],
      ['passwordHash', /users_with_account_complete/],
      ['termsAcceptedAt', /users_with_account_complete/],
      ['termsVersion', /users_with_account_complete/],
    ])('AC-3 · the database refuses a psychologist without %s', async (field, constraint) => {
      // Arrange
      const crp = fakeCrp()
      const data = { name: 'Ana Souza', email: fakeEmail(), crp, crpKey: crp, passwordHash: 'x', termsAcceptedAt: new Date(), termsVersion: '1' }

      // Act
      const creating = t.prisma.user.create({ data: { ...data, [field]: null } })

      // Assert
      await expect(creating).rejects.toThrow(constraint)
    })
  })

  describe('an admin whose access was taken away', () => {
    let removed: PlatformAdmin

    beforeAll(async () => {
      removed = await platformAdmin(t, created)
      await runFromGuide(t, 'UPDATE', removed.email)
    }, SETUP_TIMEOUT)

    it('AC-4 · cannot sign in', async () => {
      // Act
      const response = await post(t, '/api/auth/sign-in', { email: removed.email, password: removed.password })

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.accountDeactivated, reason: 'account-deactivated' })
    })

    it('AC-4 · has the token refused at once by the admin routes', async () => {
      // Act
      const response = await removed.accounts()

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual(SIGN_IN_REQUIRED)
    })

    it('AC-4 · has the sessions ended by the refresh', async () => {
      // Act
      const response = await refresh(removed.cookie)

      // Assert
      expect(response.status).toBe(401)
      expect(await t.prisma.session.count({ where: { userId: removed.userId, endedAt: null } })).toBe(0)
    })
  })

  it('AC-4 · the statement of the guide leaves a psychologist as she was', async () => {
    // Arrange
    const owner = await psychologist()

    // Act
    const changed = await runFromGuide(t, 'UPDATE', owner.email)

    // Assert
    expect(changed).toBe(0)
    expect(await t.prisma.user.findUnique({ where: { email: owner.email } })).toMatchObject({ active: true })
  })

  describe('accounts', () => {
    it('AC-5 · lists the accounts from the newest to the oldest', async () => {
      // Arrange
      const first = await psychologist()
      const second = await psychologist()

      // Act
      const response = await admin.accounts({ page: '1', size: '100' })

      // Assert
      expect(response.status).toBe(200)
      const ids = (response.body.accounts as { id: string }[]).map(({ id }) => id)
      expect(ids.filter((id) => [first.accountId, second.accountId].includes(id))).toEqual([second.accountId, first.accountId])
    })

    it('AC-6 · answers one page at a time, with the total', async () => {
      // Arrange
      await psychologist()

      // Act
      const response = await admin.accounts({ page: '1', size: '1' })

      // Assert
      expect(response.body).toMatchObject({ accounts: [{ id: expect.any(String) }], total: expect.any(Number), page: 1, size: 1 })
      expect(response.body.accounts).toHaveLength(1)
    })

    it('AC-6 · a page past the end comes empty, with the total', async () => {
      // Arrange
      await psychologist()

      // Act
      const response = await admin.accounts({ page: '1000000', size: '100' })

      // Assert
      expect(response.body.accounts).toEqual([])
      expect(response.body.total).toBeGreaterThan(0)
    })

    it('AC-8 · deactivating ends the open sessions', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await admin.setActive(owner.accountId, false)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id: owner.accountId, active: false })
      expect(await t.prisma.session.count({ where: { accountId: owner.accountId, endedAt: null } })).toBe(0)
    })

    it('AC-8 · who uses a deactivated account cannot sign in', async () => {
      // Arrange
      const owner = await psychologist()
      const { password } = await withPassword(owner)
      await admin.setActive(owner.accountId, false).expect(200)

      // Act
      const response = await post(t, '/api/auth/sign-in', { email: owner.email, password })

      // Assert
      expect(response.status).toBe(403)
      expect(response.body.reason).toBe('account-deactivated')
    })

    it('AC-8 · who uses a deactivated account cannot refresh', async () => {
      // Arrange
      const owner = await psychologist()
      const { session } = await withPassword(owner)
      await admin.setActive(owner.accountId, false).expect(200)

      // Act
      const response = await refresh(session.cookie)

      // Assert
      expect(response.status).toBe(401)
    })

    it('AC-8 · the token issued before the deactivation works until it expires', async () => {
      // Arrange
      const owner = await psychologist()
      await admin.setActive(owner.accountId, false).expect(200)

      // Act
      const response = await owner.list({ from: '2026-12-01', to: '2026-12-02' })

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-8 · deactivating keeps what is stored', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      await admin.setActive(owner.accountId, false).expect(200)

      // Assert
      const patients = await t.prisma.patient.findMany({ where: { accountId: owner.accountId } })
      expect(patients.map(({ id }) => id)).toEqual([owner.patientId])
    })

    it('AC-8 · deactivating leaves the sessions of other accounts open', async () => {
      // Arrange
      const [owner, other] = [await psychologist(), await psychologist()]

      // Act
      await admin.setActive(owner.accountId, false).expect(200)

      // Assert
      expect(await t.prisma.session.count({ where: { accountId: other.accountId, endedAt: null } })).toBe(1)
      expect((await account(other.accountId)).active).toBe(true)
    })

    it('AC-9 · reactivating makes the account active again', async () => {
      // Arrange
      const owner = await psychologist()
      await admin.setActive(owner.accountId, false).expect(200)

      // Act
      const response = await admin.setActive(owner.accountId, true)

      // Assert
      expect(response.body).toMatchObject({ id: owner.accountId, active: true })
    })

    it('AC-9 · after it, she signs in and finds her patients', async () => {
      // Arrange
      const owner = await psychologist()
      const { password } = await withPassword(owner)
      await admin.setActive(owner.accountId, false).expect(200)
      await admin.setActive(owner.accountId, true).expect(200)
      const again = await signIn(t, owner.email, password)

      // Act
      const response = await again.as('get', `/api/patients/${owner.patientId}`)

      // Assert
      expect(response.status).toBe(200)
    })

    it.each([true, false])('AC-10 · asking again for active %s answers the account as it is', async (active) => {
      // Arrange
      const owner = await psychologist()
      await admin.setActive(owner.accountId, active).expect(200)
      const before = await account(owner.accountId)

      // Act
      const response = await admin.setActive(owner.accountId, active)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id: owner.accountId, active })
      expect(await account(owner.accountId)).toEqual(before)
    })

    it.each([
      ['does not exist', randomUUID()],
      ['is not valid', 'abc'],
    ])('AC-10 · answers 404 to an id that %s', async (_, id) => {
      // Act
      const response = await admin.setActive(id, false)

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: 'Conta não encontrada.' })
    })

    it.each([undefined, null, 'false', 0])('AC-10 · refuses active %p and changes nothing', async (active) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await admin.setActive(owner.accountId, active)

      // Assert
      expect(response.status).toBe(400)
      expect((await account(owner.accountId)).active).toBe(true)
    })
  })

  describe('access', () => {
    it('AC-11 · refuses the list to a psychologist', async () => {
      // Arrange
      const owner = await psychologist()
      const { session } = await withPassword(owner)

      // Act
      const response = await session.accounts()

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual(NO_ACCESS)
    })

    it('AC-11 · refuses to a psychologist the change of an account, even hers', async () => {
      // Arrange
      const owner = await psychologist()
      const { session } = await withPassword(owner)

      // Act
      const response = await session.setActive(owner.accountId, false)

      // Assert
      expect(response.status).toBe(403)
      expect((await account(owner.accountId)).active).toBe(true)
    })

    it('AC-12 · refuses to an admin every route that is not theirs or of the session', async () => {
      // Arrange
      const owner = await psychologist()
      // The links of a reminder answer to who has the token, signed in or not (SPEC-031, AC-13)
      // and an image to who has its signed address (SPEC-036, AC-15)
      const PUBLIC = [...['read', 'answer', 'stop'].map((action) => `post /api/reminder-links/${action}`), 'get /api/photos/:id/:size']
      // Read from the app itself, so a route added later is tried too
      const routes = routesOf(t).filter(([method, path]) => !/^\/(health|api\/(auth|platform-admin))\b/.test(path) && !PUBLIC.includes(`${method} ${path}`))

      // Act
      const answers: unknown[] = []
      for (const [method, path] of routes) {
        answers.push([method, path, (await admin.as(method, path.replace(/:\w+/g, owner.patientId))).status])
      }

      // Assert
      expect(routes.length).toBeGreaterThanOrEqual(30)
      expect(answers).toEqual(routes.map(([method, path]) => [method, path, 403]))
    })

    it('AC-12 · refuses an admin who was given an account by mistake', async () => {
      // Arrange
      const owner = await psychologist()
      const mistaken = await platformAdmin(t, created)
      await t.prisma.membership.create({ data: { userId: mistaken.userId, accountId: owner.accountId, role: 'member' } })
      const again = await signIn(t, mistaken.email, mistaken.password)

      // Act
      const response = await again.as('get', `/api/patients/${owner.patientId}`)

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual(NO_ACCESS)
    })

    it('AC-12 · a psychologist turned into an admin loses the session of her account', async () => {
      // Arrange
      const owner = await psychologist()
      const { session } = await withPassword(owner)
      await t.prisma.user.update({ where: { email: owner.email }, data: { platformAdmin: true } })

      // Act
      const response = await refresh(session.cookie)

      // Assert
      expect(response.status).toBe(401)
    })

    it('AC-2 · an admin given a deactivated account by mistake still creates a password', async () => {
      // Arrange
      const owner = await psychologist()
      await admin.setActive(owner.accountId, false).expect(200)
      const email = fakeEmail()
      created.push(email)
      await runFromGuide(t, 'INSERT', email)
      const { id } = await t.prisma.user.findUniqueOrThrow({ where: { email } })
      await t.prisma.membership.create({ data: { userId: id, accountId: owner.accountId, role: 'member' } })

      // Act
      const creating = createPassword(t, email, 'Segura#2026')

      // Assert
      await expect(creating).resolves.toBeUndefined()
    })

    it.each([
      ['get', '/api/platform-admin/accounts'],
      ['put', `/api/platform-admin/accounts/${randomUUID()}/active`],
    ] as const)('AC-13 · answers 401 to %s %s without a token', async (method, path) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](path)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual(SIGN_IN_REQUIRED)
    })

    it('AC-13 · answers 401 to a signed token that is not an access token', async () => {
      // Arrange
      const invalid = t.app.get(JwtService, { strict: false }).sign({ sub: admin.userId, typ: 'outro' })

      // Act
      const response = await admin.accounts().set('Authorization', `Bearer ${invalid}`)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual(SIGN_IN_REQUIRED)
    })

    it('AC-13 · a signed token of a psychologist without the account is not one of an admin', async () => {
      // Arrange
      const owner = await psychologist()
      const token = t.app.get(JwtService, { strict: false }).sign({ sub: owner.userId, sid: randomUUID(), typ: ACCESS_TOKEN_TYPE })

      // Act
      const response = await admin.accounts().set('Authorization', `Bearer ${token}`)

      // Assert
      expect(response.status).toBe(401)
    })

    it('AC-14 · each account has only the fields of the contract, and is not cached', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await admin.accounts({ size: '100' })

      // Assert
      const { createdAt } = await account(owner.accountId)
      const listed = (response.body.accounts as { id: string }[]).find(({ id }) => id === owner.accountId)
      expect(listed).toEqual({
        id: owner.accountId,
        name: 'Ana Souza',
        email: owner.email,
        createdAt: createdAt.toISOString(),
        active: true,
        ...USE_FIELDS,
      })
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-14 · the answer of a change has the same fields and is not cached', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await admin.setActive(owner.accountId, false)

      // Assert
      expect(response.body).toEqual({
        id: owner.accountId,
        name: 'Ana Souza',
        email: owner.email,
        createdAt: expect.any(String),
        active: false,
        ...USE_FIELDS,
      })
      expect(response.headers['cache-control']).toBe('no-store')
    })
  })

  // SPEC-017 · Find the accounts and follow their use as the platform admin
  describe('finding and following the accounts', () => {
    /** A word in the names of one test only, so the accounts of the other tests running at the same time do not get in. */
    const tag = () => randomUUID().slice(0, 8)

    async function named(name: string, data: { active?: boolean; createdAt?: Date } = {}) {
      const owner = await psychologist()
      await t.prisma.account.update({ where: { id: owner.accountId }, data: { name, searchKey: searchKey(name), ...data } })
      return owner
    }

    async function found(query: Record<string, string>) {
      const response = await admin.accounts({ size: '100', ...query })
      return (response.body.accounts as AccountSummary[]).map(({ id }) => id)
    }

    function monthStart() {
      return saoPauloInstant(`${saoPauloParts(new Date()).date.slice(0, 7)}-01`, '00:00')
    }

    function appointment(owner: Psychologist, startsAt: Date, status = 'scheduled') {
      return t.prisma.appointment.create({
        data: {
          accountId: owner.accountId,
          patientId: owner.patientId,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 50 * 60_000),
          durationMinutes: 50,
          type: 'session',
          status,
        },
      })
    }

    async function summaryOf(accountId: string) {
      const response = await admin.accounts({ size: '100' })
      return (response.body.accounts as AccountSummary[]).find(({ id }) => id === accountId)
    }

    it('AC-2 · counts every patient of the account, active or not', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.addPatient('João Lima')
      await owner.addPatient('Pedro Lima')
      await owner.deactivate(await owner.addPatient('Rosa Lima')).expect(200)

      // Act
      const summary = await summaryOf(owner.accountId)

      // Assert
      expect(summary?.patients).toBe(4)
    })

    it('AC-2 · counts the appointments of the month that started and are not cancelled', async () => {
      // Arrange
      const owner = await psychologist()
      const start = monthStart()
      for (let i = 0; i < 3; i++) await appointment(owner, start)
      await appointment(owner, start, 'cancelled')
      await appointment(owner, new Date(Date.now() + 60 * 60_000))
      await appointment(owner, new Date(Date.now() + 2 * 60 * 60_000))
      await appointment(owner, new Date(start.getTime() - 60_000))

      // Act
      const summary = await summaryOf(owner.accountId)

      // Assert
      expect(summary?.appointmentsThisMonth).toBe(3)
    })

    it('AC-3 · gives the last use of a session of the account', async () => {
      // Arrange
      const owner = await psychologist()
      const last = saoPauloInstant('2026-12-31', '23:30')
      await t.prisma.session.updateMany({ where: { accountId: owner.accountId }, data: { lastUsedAt: new Date('2026-06-01T12:00:00Z') } })
      await t.prisma.session.create({ data: { userId: owner.userId, accountId: owner.accountId, lastUsedAt: last } })

      // Act
      const summary = await summaryOf(owner.accountId)

      // Assert
      expect(summary?.lastAccessAt).toBe(last.toISOString())
    })

    it('AC-3 · gives no last access to an account none of whose users ever signed in', async () => {
      // Arrange
      const owner = await psychologist()
      await t.prisma.session.deleteMany({ where: { accountId: owner.accountId } })

      // Act
      const summary = await summaryOf(owner.accountId)

      // Assert
      expect(summary?.lastAccessAt).toBeNull()
    })

    it('AC-4 · each account has only the fields of the contract, and is not cached', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await admin.accounts({ size: '100' })

      // Assert
      const listed = (response.body.accounts as AccountSummary[]).find(({ id }) => id === owner.accountId)
      expect(Object.keys(listed ?? {}).sort((a, b) => a.localeCompare(b))).toEqual(['active', 'appointmentsThisMonth', 'createdAt', 'email', 'id', 'lastAccessAt', 'name', 'patients'])
      expect(listed).toMatchObject({ patients: 1, appointmentsThisMonth: 0 })
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-5 · the sign-up keeps the name of the account ready to be searched', async () => {
      // Act
      const owner = await psychologist()

      // Assert
      expect((await account(owner.accountId)).searchKey).toBe('ana souza')
    })

    it('AC-5 · finds the accounts by the name, ignoring case and accents', async () => {
      // Arrange
      const word = tag()
      const luiza = await named(`Clínica Luíza ${word}`)
      await named(`Clínica Marta ${word}`)

      // Act
      const ids = await found({ search: `LUIZA ${word}` })

      // Assert
      expect(ids).toEqual([luiza.accountId])
    })

    it('AC-5 · finds the accounts by the e-mail of the owner, ignoring case', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const ids = await found({ search: owner.email.toUpperCase() })

      // Assert
      expect(ids).toEqual([owner.accountId])
    })

    it.each([
      ['100%', '1000'],
      ['a_b', 'axb'],
    ])('AC-5 · searches %s as text, not finding %s', async (literally, wildcard) => {
      // Arrange
      const word = tag()
      const match = await named(`Sala ${literally} ${word}`)
      await named(`Sala ${wildcard} ${word}`)

      // Act
      const ids = await found({ search: `${literally} ${word}` })

      // Assert
      expect(ids).toEqual([match.accountId])
    })

    it('AC-6 · shows only the deactivated accounts', async () => {
      // Arrange
      const word = tag()
      await named(`Clínica Ativa ${word}`)
      const deactivated = await named(`Clínica Parada ${word}`, { active: false })

      // Act
      const ids = await found({ search: word, status: 'deactivated' })

      // Assert
      expect(ids).toEqual([deactivated.accountId])
    })

    it('AC-7 · shows the accounts created in the period, in Brasília', async () => {
      // Arrange
      const word = tag()
      await named(`Antes ${word}`, { createdAt: new Date('2026-03-01T02:59:00Z') })
      const first = await named(`Primeira ${word}`, { createdAt: new Date('2026-03-01T03:00:00Z') })
      const last = await named(`Última ${word}`, { createdAt: new Date('2026-04-01T02:59:00Z') })
      await named(`Depois ${word}`, { createdAt: new Date('2026-04-01T03:00:00Z') })

      // Act
      const ids = await found({ search: word, from: '2026-03-01', to: '2026-03-31' })

      // Assert
      expect(ids).toEqual([last.accountId, first.accountId])
    })

    it('AC-7 · a blank side of the period stays open', async () => {
      // Arrange
      const word = tag()
      await named(`Antes ${word}`, { createdAt: new Date('2026-03-01T02:59:00Z') })
      const after = await named(`Depois ${word}`, { createdAt: new Date('2026-04-01T03:00:00Z') })

      // Act
      const ids = await found({ search: word, from: '2026-03-01', to: '' })

      // Assert
      expect(ids).toEqual([after.accountId])
    })

    it('AC-8 · combines the filters, and the total counts only the accounts that match all of them', async () => {
      // Arrange
      const word = tag()
      await named(`Clínica ${word}`, { createdAt: new Date('2026-03-10T12:00:00Z') })
      await named(`Clínica ${word}`, { active: false, createdAt: new Date('2026-03-10T12:00:00Z') })
      const match = await named(`Clínica ${word}`, { active: false, createdAt: new Date('2026-05-10T12:00:00Z') })

      // Act
      const response = await admin.accounts({ search: word, status: 'deactivated', from: '2026-05-01', size: '100' })

      // Assert
      expect(response.body).toMatchObject({ total: 1, accounts: [{ id: match.accountId }] })
    })

    it.each([
      [{ from: '2026-04-01', to: '2026-03-31' }, { to: PLATFORM_ADMIN_MESSAGES.period }],
      [{ from: '2026-02-30' }, { from: 'Informe uma data válida.' }],
      [{ status: 'all' }, { status: 'Escolha uma situação válida.' }],
      [{ search: 'a'.repeat(201) }, { search: 'Informe uma busca de até 200 caracteres.' }],
    ])('AC-11 · answers 400 to %o, with the message of the field', async (query, fields) => {
      // Act
      const response = await admin.accounts(query)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: 'Confira os campos destacados.', fields })
    })

    it('AC-13 · the answer of a change keeps the counts', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.addPatient('João Lima')

      // Act
      const response = await admin.setActive(owner.accountId, false)

      // Assert
      expect(response.body).toMatchObject({ active: false, patients: 2, appointmentsThisMonth: 0, lastAccessAt: expect.any(String) })
    })

    it('AC-14 · refuses the filtered list to a psychologist', async () => {
      // Arrange
      const owner = await psychologist()
      const { session } = await withPassword(owner)

      // Act
      const response = await session.accounts({ search: 'ana', status: 'active', from: '2026-01-01' })

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual(NO_ACCESS)
    })

    it('AC-14 · answers 401 to the filtered list without a token', async () => {
      // Act
      const response = await request(t.app.getHttpServer()).get('/api/platform-admin/accounts').query({ status: 'deactivated' })

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual(SIGN_IN_REQUIRED)
    })
  })

  it.each([
    [false, 'deactivated'],
    [true, 'reactivated'],
  ])('AC-17 · the change to active %s is logged with the ids only', async (active, done) => {
    // Arrange
    const owner = await psychologist()
    await t.prisma.account.update({ where: { id: owner.accountId }, data: { active: !active } })
    const before = t.logger.lines.length

    // Act
    await admin.setActive(owner.accountId, active).expect(200)

    // Assert
    const lines = t.logger.lines.slice(before).join('\n')
    expect(lines).toContain(`Account ${owner.accountId} ${done} by the platform admin ${admin.userId}`)
    for (const personal of [owner.email, admin.email, 'Ana Souza', 'Rita Alves']) expect(lines).not.toContain(personal)
  })
})
