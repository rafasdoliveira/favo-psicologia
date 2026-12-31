import { SESSION_MESSAGES } from '@favo/shared'
import { JwtService } from '@nestjs/jwt'
import { createHash } from 'node:crypto'
import request from 'supertest'
import { createTestApp, deleteUsers, fakeCrp, fakeEmail, fakeIp, TestApp } from './support/test-app'

const PASSWORD = 'Segura#2026'
const HOUR = 3_600_000

// SPEC-002 · Sign in and out (needs the database from docker-compose.yml)
describe('sign in and out', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterEach(() => {
    t.mail.failing = false
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  function http() {
    return request(t.app.getHttpServer())
  }

  function post(path: string, body: object = {}, ip = fakeIp()) {
    return http().post(path).set('X-Forwarded-For', ip).send(body)
  }

  async function createUser({ confirmed = true } = {}) {
    const email = fakeEmail()
    created.push(email)
    await post('/api/auth/sign-up', {
      name: 'Ana Souza',
      crp: fakeCrp(),
      email,
      password: PASSWORD,
      acceptedTerms: true, features: { seesPatients: true, subletsRooms: false },
    }).expect(201)
    if (confirmed) await post('/api/auth/confirm-email', { token: t.mail.lastLinkTo(email) }).expect(200)
    return email
  }

  /** The refresh cookie of a response, as the browser sends it back. */
  function refreshCookie(response: request.Response) {
    const cookies = ([] as string[]).concat(response.headers['set-cookie'] ?? [])
    const cookie = cookies.find((c) => c.startsWith('favo_refresh='))
    if (!cookie) throw new Error('No refresh cookie')
    return cookie.split(';')[0]
  }

  async function signIn(email: string) {
    const response = await post('/api/auth/sign-in', { email, password: PASSWORD }).expect(200)
    return { accessToken: response.body.accessToken as string, cookie: refreshCookie(response) }
  }

  function refresh(cookie?: string) {
    const req = http().post('/api/auth/refresh')
    return cookie ? req.set('Cookie', cookie) : req
  }

  function sessionOf(cookie: string) {
    const tokenHash = createHash('sha256').update(decodeURIComponent(cookie.split('=')[1])).digest('hex')
    return t.prisma.refreshToken.findUnique({ where: { tokenHash }, include: { session: true } })
  }

  describe('POST /api/auth/sign-in', () => {
    it('AC-1 · answers 200 with an access token and sets the refresh cookie', async () => {
      // Arrange
      const email = await createUser()

      // Act
      const response = await post('/api/auth/sign-in', { email, password: PASSWORD })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ accessToken: expect.any(String), expiresIn: 900 })
      expect(response.body.user).toMatchObject({ name: 'Ana Souza', email })
      const cookie = ([] as string[]).concat(response.headers['set-cookie']).find((c) => c.startsWith('favo_refresh='))
      expect(cookie).toMatch(/HttpOnly/)
      expect(cookie).toMatch(/Secure/)
      expect(cookie).toMatch(/SameSite=Strict/)
      expect(cookie).toMatch(/Path=\/api\/auth/)
    })

    it('AC-10 · answers 401 with the generic message to a wrong password', async () => {
      // Arrange
      const email = await createUser()

      // Act
      const response = await post('/api/auth/sign-in', { email, password: 'Outra#2026' })

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.wrongCredentials })
    })

    it('AC-10 · answers 401 with the same generic message to an e-mail without an account', async () => {
      // Act
      const response = await post('/api/auth/sign-in', { email: fakeEmail(), password: PASSWORD })

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.wrongCredentials })
    })

    it('AC-11 · lets at most 5 of 8 simultaneous wrong sign-ins for one e-mail be checked', async () => {
      // Arrange
      const email = await createUser()

      // Act
      const responses = await Promise.all(
        Array.from({ length: 8 }, () => post('/api/auth/sign-in', { email, password: 'Errada#2026' })),
      )

      // Assert
      const statuses = responses.map((response) => response.status)
      expect(statuses.filter((status) => status === 401).length).toBeLessThanOrEqual(5)
      expect(statuses.filter((status) => status === 429).length).toBeGreaterThanOrEqual(3)
    })

    it('AC-11 · answers 429 after 5 failed sign-ins for the same e-mail, even with the right password', async () => {
      // Arrange
      const email = await createUser()
      for (let i = 0; i < 5; i++) await post('/api/auth/sign-in', { email, password: 'Errada#2026' }).expect(401)

      // Act
      const response = await post('/api/auth/sign-in', { email, password: PASSWORD })

      // Assert
      expect(response.status).toBe(429)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.tooManySignIns })
    })

    it('AC-11 · answers 429 after 20 failed sign-ins from the same IP', async () => {
      // Arrange
      const email = await createUser()
      const ip = fakeIp()
      for (let i = 0; i < 20; i++) await post('/api/auth/sign-in', { email: fakeEmail(), password: 'Errada#2026' }, ip).expect(401)

      // Act
      const response = await post('/api/auth/sign-in', { email, password: PASSWORD }, ip)

      // Assert
      expect(response.status).toBe(429)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.tooManySignIns })
    })

    it('AC-12 · refuses an unconfirmed e-mail with 403 and creates no session', async () => {
      // Arrange
      const email = await createUser({ confirmed: false })

      // Act
      const response = await post('/api/auth/sign-in', { email, password: PASSWORD })

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.emailNotConfirmed, reason: 'email-not-confirmed' })
      expect(response.headers['set-cookie']).toBeUndefined()
      expect(await t.prisma.session.count({ where: { user: { email } } })).toBe(0)
    })

    it('AC-13 · refuses a deactivated user with 403 and creates no session', async () => {
      // Arrange
      const email = await createUser()
      await t.prisma.user.update({ where: { email }, data: { active: false } })

      // Act
      const response = await post('/api/auth/sign-in', { email, password: PASSWORD })

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.accountDeactivated, reason: 'account-deactivated' })
      expect(await t.prisma.session.count({ where: { user: { email } } })).toBe(0)
    })

    it('AC-13 · refuses a user of a deactivated account with 403', async () => {
      // Arrange
      const email = await createUser()
      await t.prisma.account.updateMany({ where: { memberships: { some: { user: { email } } } }, data: { active: false } })

      // Act
      const response = await post('/api/auth/sign-in', { email, password: PASSWORD })

      // Assert
      expect(response.status).toBe(403)
      expect(response.body.reason).toBe('account-deactivated')
    })

    it('AC-15 · answers 400 when the e-mail or the password is empty', async () => {
      // Act
      const response = await post('/api/auth/sign-in', { email: '', password: '' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({
        email: SESSION_MESSAGES.missingCredentials,
        password: SESSION_MESSAGES.missingCredentials,
      })
    })
  })

  describe('GET /api/auth/me', () => {
    it('AC-2 · answers the signed-in user and her account, without hashes or tokens', async () => {
      // Arrange
      const email = await createUser()
      const { accessToken } = await signIn(email)
      const user = await t.prisma.user.findUniqueOrThrow({ where: { email }, include: { memberships: { include: { account: true } } } })

      // Act
      const response = await http().get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        id: user.id,
        name: 'Ana Souza',
        email,
        platformAdmin: false,
        account: { id: user.memberships[0].accountId, name: user.memberships[0].account.name, features: { seesPatients: true, subletsRooms: false } },
      })
    })

    it('AC-4 · answers 401 to an access token older than 15 minutes', async () => {
      // Arrange
      const email = await createUser()
      const { accessToken } = await signIn(email)
      const payload = t.app.get(JwtService).decode<Record<string, unknown>>(accessToken)
      const expired = t.app.get(JwtService).sign(
        { sub: payload.sub, acc: payload.acc, sid: payload.sid, typ: 'access' },
        { expiresIn: -1 },
      )

      // Act
      const response = await http().get('/api/auth/me').set('Authorization', `Bearer ${expired}`)

      // Assert
      expect(response.status).toBe(401)
    })

    it('AC-2 · refuses a signed token that is not an access token', async () => {
      // Arrange
      const email = await createUser()
      const { accessToken } = await signIn(email)
      const jwt = t.app.get(JwtService)
      const payload = jwt.decode<Record<string, unknown>>(accessToken)
      const other = jwt.sign({ sub: payload.sub, acc: payload.acc, sid: payload.sid, typ: 'password-reset' })

      // Act
      const response = await http().get('/api/auth/me').set('Authorization', `Bearer ${other}`)

      // Assert
      expect(response.status).toBe(401)
    })

    it('answers 401 without an access token', async () => {
      // Act
      const response = await http().get('/api/auth/me')

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })
  })

  describe('POST /api/auth/refresh', () => {
    it('AC-3 · gives a new access token from the refresh cookie, without the password', async () => {
      // Arrange
      const email = await createUser()
      const { cookie } = await signIn(email)

      // Act
      const response = await refresh(cookie)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ accessToken: expect.any(String), user: { email } })
    })

    it('AC-5 · returns a new refresh cookie and the previous one stops working', async () => {
      // Arrange
      const email = await createUser()
      const { cookie } = await signIn(email)

      // Act
      const response = await refresh(cookie)

      // Assert
      const newCookie = refreshCookie(response)
      expect(newCookie).not.toBe(cookie)
      expect((await sessionOf(cookie))?.replacedAt).toBeInstanceOf(Date)
      expect((await sessionOf(newCookie))?.replacedAt).toBeNull()
    })

    it('AC-6 · ends the whole session when a replaced refresh token is used again', async () => {
      // Arrange
      const email = await createUser()
      const { cookie } = await signIn(email)
      const newCookie = refreshCookie(await refresh(cookie).expect(200))

      // Act
      const response = await refresh(cookie)

      // Assert
      expect(response.status).toBe(401)
      expect((await sessionOf(newCookie))?.session.endedAt).toBeInstanceOf(Date)
    })

    it('AC-7 · ends a session without a refresh for 12 hours', async () => {
      // Arrange
      const email = await createUser()
      const { cookie } = await signIn(email)
      const stored = await sessionOf(cookie)
      await t.prisma.session.update({
        where: { id: stored!.sessionId },
        data: { lastUsedAt: new Date(Date.now() - 12 * HOUR - 1000) },
      })

      // Act
      const response = await refresh(cookie)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.sessionExpired, reason: 'session-expired' })
    })

    it('AC-7 · ends a session started 30 days ago, even if used', async () => {
      // Arrange
      const email = await createUser()
      const { cookie } = await signIn(email)
      const stored = await sessionOf(cookie)
      await t.prisma.session.update({
        where: { id: stored!.sessionId },
        data: { createdAt: new Date(Date.now() - 30 * 24 * HOUR - 1000) },
      })

      // Act
      const response = await refresh(cookie)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body.reason).toBe('session-expired')
    })

    it('AC-7 · answers that there is no session to a malformed refresh cookie', async () => {
      // Act
      const response = await refresh('favo_refresh=%E0%A4%A')

      // Assert
      expect(response.status).toBe(401)
      expect(response.body.reason).toBe('no-session')
    })

    it('AC-7 · answers that there is no session when the browser has no refresh cookie', async () => {
      // Act
      const response = await refresh()

      // Assert
      expect(response.status).toBe(401)
      expect(response.body.reason).toBe('no-session')
    })

    it('AC-14 · ends every session of a user whose account was deactivated, at the next refresh', async () => {
      // Arrange
      const email = await createUser()
      const first = await signIn(email)
      const second = await signIn(email)
      await t.prisma.account.updateMany({ where: { memberships: { some: { user: { email } } } }, data: { active: false } })

      // Act
      const response = await refresh(first.cookie)

      // Assert
      expect(response.status).toBe(401)
      expect((await sessionOf(second.cookie))?.session.endedAt).toBeInstanceOf(Date)
    })

    it('AC-14 · keeps an access token issued before the deactivation working until it expires', async () => {
      // Arrange
      const email = await createUser()
      const { accessToken } = await signIn(email)
      await t.prisma.user.update({ where: { email }, data: { active: false } })

      // Act
      const response = await http().get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`)

      // Assert
      expect(response.status).toBe(200)
    })
  })

  describe('POST /api/auth/sign-out', () => {
    it('AC-8 · ends the session, clears the cookie, and the refresh token no longer works', async () => {
      // Arrange
      const email = await createUser()
      const { cookie } = await signIn(email)

      // Act
      const response = await http().post('/api/auth/sign-out').set('Cookie', cookie)

      // Assert
      expect(response.status).toBe(204)
      const cleared = ([] as string[]).concat(response.headers['set-cookie']).find((c) => c.startsWith('favo_refresh='))
      expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/)
      expect((await sessionOf(cookie))?.session.endedAt).toBeInstanceOf(Date)
    })
  })

  it('AC-16 · stores the refresh token only as a hash and logs no password, token or e-mail', async () => {
    // Arrange
    const email = await createUser()
    t.logger.lines.length = 0

    // Act
    const response = await post('/api/auth/sign-in', { email, password: PASSWORD })

    // Assert
    const cookie = refreshCookie(response)
    const token = decodeURIComponent(cookie.split('=')[1])
    expect(await t.prisma.refreshToken.count({ where: { tokenHash: token } })).toBe(0)
    expect(await sessionOf(cookie)).not.toBeNull()
    expect(JSON.stringify(response.body)).not.toContain(token)
    const logs = t.logger.lines.join('\n')
    for (const secret of [PASSWORD, token, response.body.accessToken as string, email]) expect(logs).not.toContain(secret)
  })

  it('AC-16 · the refresh answer carries only the new access token, never a refresh token', async () => {
    // Arrange
    const email = await createUser()
    const { cookie } = await signIn(email)
    t.logger.lines.length = 0

    // Act
    const response = await refresh(cookie)

    // Assert
    const tokens = [cookie, refreshCookie(response)].map((c) => decodeURIComponent(c.split('=')[1]))
    for (const token of tokens) {
      expect(JSON.stringify(response.body)).not.toContain(token)
      expect(t.logger.lines.join('\n')).not.toContain(token)
    }
    expect(t.logger.lines.join('\n')).not.toContain(email)
  })

  it('AC-16 · the answers of me and sign-out carry no token', async () => {
    // Arrange
    const email = await createUser()
    const { accessToken, cookie } = await signIn(email)
    const me = await http().get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`)

    // Act
    const signOut = await http().post('/api/auth/sign-out').set('Cookie', cookie)

    // Assert
    const token = decodeURIComponent(cookie.split('=')[1])
    for (const body of [JSON.stringify(me.body), signOut.text]) {
      expect(body).not.toContain(token)
      expect(body).not.toContain(accessToken)
    }
  })

  it('AC-16 · refused sign-ins log no password or e-mail', async () => {
    // Arrange
    const unconfirmed = await createUser({ confirmed: false })
    const wrong = await createUser()
    t.logger.lines.length = 0
    await post('/api/auth/sign-in', { email: unconfirmed, password: PASSWORD }).expect(403)

    // Act
    await post('/api/auth/sign-in', { email: wrong, password: 'Errada#2026' })

    // Assert
    const logs = t.logger.lines.join('\n')
    for (const secret of [PASSWORD, 'Errada#2026', unconfirmed, wrong]) expect(logs).not.toContain(secret)
  })
})
