import { PASSWORD_RESET_MESSAGES, SIGN_UP_MESSAGES, TOO_MANY_ATTEMPTS } from '@favo/shared'
import { verify } from '@node-rs/argon2'
import { createHash } from 'node:crypto'
import request from 'supertest'
import { PasswordResetService } from '../src/auth/password-reset.service'
import { createTestApp, deleteUsers, fakeCrp, fakeEmail, fakeIp, TestApp } from './support/test-app'

const PASSWORD = 'Segura#2026'
const NEW_PASSWORD = 'Nova#Senha2026'
const HOUR = 3_600_000

// SPEC-003 · Reset a forgotten password (needs the database from docker-compose.yml)
describe('reset a forgotten password', () => {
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

  function post(path: string, body: object = {}, ip = fakeIp()) {
    return request(t.app.getHttpServer()).post(path).set('X-Forwarded-For', ip).send(body)
  }

  async function createUser({ confirmed = true } = {}) {
    const email = fakeEmail()
    created.push(email)
    await post('/api/auth/sign-up', {
      name: 'Ana Souza',
      crp: fakeCrp(),
      email,
      password: PASSWORD,
      acceptedTerms: true,
    }).expect(201)
    if (confirmed) await post('/api/auth/confirm-email', { token: t.mail.lastLinkTo(email) }).expect(200)
    return email
  }

  /** Asks for a link and waits for the work the answer does not wait for (AC-5). */
  async function forgot(email: string, ip = fakeIp()) {
    const response = await post('/api/auth/forgot-password', { email }, ip)
    await t.app.get(PasswordResetService).whenIdle()
    return response
  }

  async function requestLink(email: string) {
    const response = await forgot(email)
    if (response.status !== 200) throw new Error(`forgot-password answered ${response.status}`)
    return t.mail.lastLinkTo(email, 'reset-password')
  }

  function reset(token: string, password = NEW_PASSWORD, confirmation = password) {
    return post('/api/auth/reset-password', { token, password, confirmation })
  }

  function userOf(email: string) {
    return t.prisma.user.findUniqueOrThrow({ where: { email }, include: { resetTokens: true } })
  }

  async function passwordIs(email: string, password: string) {
    return verify((await userOf(email)).passwordHash, password)
  }

  function resetEmailsTo(email: string) {
    return t.mail.to(email).filter((message) => message.subject === 'Crie uma nova senha no Favo')
  }

  describe('POST /api/auth/forgot-password', () => {
    it('AC-1 · answers 200 with the message that names the e-mail', async () => {
      // Arrange
      const email = await createUser()

      // Act
      const response = await forgot(email)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: PASSWORD_RESET_MESSAGES.sent(email) })
    })

    it('AC-2 · sends one e-mail with a link to /reset-password valid for 1 hour', async () => {
      // Arrange
      const email = await createUser()
      const before = Date.now()

      // Act
      await forgot(email)

      // Assert
      const sent = resetEmailsTo(email)
      expect(sent).toHaveLength(1)
      expect(sent[0].text).toMatch(/http:\/\/localhost:5173\/reset-password\?token=[\w-]+/)
      const token = t.mail.lastLinkTo(email, 'reset-password')
      const tokenHash = createHash('sha256').update(token).digest('hex')
      const stored = await t.prisma.passwordResetToken.findUniqueOrThrow({ where: { tokenHash } })
      expect(stored.expiresAt.getTime() - before).toBeGreaterThanOrEqual(HOUR - 1000)
      expect(stored.expiresAt.getTime() - before).toBeLessThanOrEqual(HOUR + 5000)
    })

    it('AC-2 · stores the token of the link only as its hash', async () => {
      // Arrange
      const email = await createUser()

      // Act
      const token = await requestLink(email)

      // Assert
      const { resetTokens } = await userOf(email)
      expect(resetTokens).toHaveLength(1)
      expect(JSON.stringify(resetTokens)).not.toContain(token)
    })

    it('AC-2 · a new link voids the earlier ones', async () => {
      // Arrange
      const email = await createUser()
      await requestLink(email)

      // Act
      await forgot(email)

      // Assert
      const { resetTokens } = await userOf(email)
      expect(resetTokens.filter((token) => token.usedAt === null)).toHaveLength(1)
      expect(resetTokens).toHaveLength(2)
    })

    it('AC-5 · answers the same to an e-mail without an account and sends nothing', async () => {
      // Arrange
      const email = fakeEmail()

      // Act
      const response = await forgot(email)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: PASSWORD_RESET_MESSAGES.sent(email) })
      expect(t.mail.to(email)).toHaveLength(0)
    })

    it('AC-5 · answers the same to a deactivated user and sends nothing', async () => {
      // Arrange
      const email = await createUser()
      await t.prisma.user.update({ where: { email }, data: { active: false } })

      // Act
      const response = await forgot(email)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: PASSWORD_RESET_MESSAGES.sent(email) })
      expect(resetEmailsTo(email)).toHaveLength(0)
    })

    it('AC-5 · answers the same to a user of a deactivated account and sends nothing', async () => {
      // Arrange
      const email = await createUser()
      await t.prisma.account.updateMany({
        where: { memberships: { some: { user: { email } } } },
        data: { active: false },
      })

      // Act
      const response = await forgot(email)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: PASSWORD_RESET_MESSAGES.sent(email) })
      expect(resetEmailsTo(email)).toHaveLength(0)
    })

    it('AC-9 · answers 429 to the sixth request of an IP in 15 minutes', async () => {
      // Arrange
      const ip = fakeIp()
      for (let i = 0; i < 5; i++) await forgot(fakeEmail(), ip)

      // Act
      const response = await forgot(fakeEmail(), ip)

      // Assert
      expect(response.status).toBe(429)
      expect(response.body).toEqual({ message: TOO_MANY_ATTEMPTS })
    })

    it('AC-9 · sends no fourth link to an e-mail in one hour, with the answer of AC-1', async () => {
      // Arrange
      const email = await createUser()
      for (let i = 0; i < 3; i++) await requestLink(email)

      // Act
      const response = await forgot(email)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: PASSWORD_RESET_MESSAGES.sent(email) })
      expect(resetEmailsTo(email)).toHaveLength(3)
    })

    it('AC-9 · simultaneous requests for one e-mail send at most 3 links', async () => {
      // Arrange
      const email = await createUser()

      // Act
      await Promise.all(Array.from({ length: 6 }, () => post('/api/auth/forgot-password', { email })))

      // Assert
      await t.app.get(PasswordResetService).whenIdle()
      expect(resetEmailsTo(email)).toHaveLength(3)
    })

    it('AC-11 · a failure of the e-mail service keeps the answer and logs no address', async () => {
      // Arrange
      const email = await createUser()
      t.mail.failing = true
      t.logger.lines.length = 0

      // Act
      const response = await forgot(email)

      // Assert
      expect(response.body).toEqual({ message: PASSWORD_RESET_MESSAGES.sent(email) })
      await new Promise((resolve) => setImmediate(resolve))
      const logs = t.logger.lines.join('\n')
      expect(logs).toContain('Failed to send the reset e-mail')
      expect(logs).not.toContain(email)
    })
  })

  describe('POST /api/auth/reset-password', () => {
    it('AC-3 · changes the password and answers with the message for the sign-in', async () => {
      // Arrange
      const email = await createUser()
      const token = await requestLink(email)

      // Act
      const response = await reset(token)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: PASSWORD_RESET_MESSAGES.passwordChanged })
      expect(await passwordIs(email, NEW_PASSWORD)).toBe(true)
    })

    it('AC-3 · the new password signs in', async () => {
      // Arrange
      const email = await createUser()
      await reset(await requestLink(email)).expect(200)

      // Act
      const response = await post('/api/auth/sign-in', { email, password: NEW_PASSWORD })

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-3 · ends every session of the user', async () => {
      // Arrange
      const email = await createUser()
      await post('/api/auth/sign-in', { email, password: PASSWORD }).expect(200)
      await post('/api/auth/sign-in', { email, password: PASSWORD }).expect(200)
      const token = await requestLink(email)

      // Act
      await reset(token)

      // Assert
      const open = await t.prisma.session.count({ where: { user: { email }, endedAt: null } })
      expect(open).toBe(0)
    })

    it('AC-3 · confirms the e-mail of a user who had not confirmed it', async () => {
      // Arrange
      const email = await createUser({ confirmed: false })
      const token = await requestLink(email)

      // Act
      await reset(token)

      // Assert
      expect((await userOf(email)).emailConfirmedAt).not.toBeNull()
    })

    it('AC-4 · sends the notice that the password changed, saying when', async () => {
      // Arrange
      const email = await createUser()
      const token = await requestLink(email)

      // Act
      await reset(token)

      // Assert
      const notice = t.mail.to(email).find((message) => message.subject === 'Sua senha do Favo foi alterada')
      expect(notice?.text).toMatch(/\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}/)
      expect(notice?.text).toContain('Esqueci minha senha')
    })

    it('AC-6 · refuses a link older than 1 hour without changing the password', async () => {
      // Arrange
      const email = await createUser()
      const token = await requestLink(email)
      await t.prisma.passwordResetToken.updateMany({
        where: { user: { email } },
        data: { expiresAt: new Date(Date.now() - 1000) },
      })

      // Act
      const response = await reset(token)

      // Assert
      expect(response.status).toBe(410)
      expect(response.body).toEqual({ result: 'expired', message: PASSWORD_RESET_MESSAGES.linkExpired })
      expect(await passwordIs(email, PASSWORD)).toBe(true)
    })

    it('AC-7 · refuses a link already used', async () => {
      // Arrange
      const email = await createUser()
      const token = await requestLink(email)
      await reset(token).expect(200)

      // Act
      const response = await reset(token, 'Outra#Senha2026')

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ result: 'invalid', message: PASSWORD_RESET_MESSAGES.linkInvalid })
      expect(await passwordIs(email, NEW_PASSWORD)).toBe(true)
    })

    it('AC-7 · refuses a link voided by a newer one', async () => {
      // Arrange
      const email = await createUser()
      const first = await requestLink(email)
      await requestLink(email)

      // Act
      const response = await reset(first)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ result: 'invalid', message: PASSWORD_RESET_MESSAGES.linkInvalid })
      expect(await passwordIs(email, PASSWORD)).toBe(true)
    })

    it('AC-7 · refuses a token that does not exist', async () => {
      // Act
      const response = await reset('token-que-nao-existe')

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ result: 'invalid', message: PASSWORD_RESET_MESSAGES.linkInvalid })
    })

    it('AC-7 · refuses a body without a token', async () => {
      // Act
      const response = await post('/api/auth/reset-password', { password: NEW_PASSWORD, confirmation: NEW_PASSWORD })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ result: 'invalid', message: PASSWORD_RESET_MESSAGES.linkInvalid })
    })

    it('AC-7 · refuses the link of a user deactivated after it was sent', async () => {
      // Arrange
      const email = await createUser()
      const token = await requestLink(email)
      await t.prisma.user.update({ where: { email }, data: { active: false } })

      // Act
      const response = await reset(token)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ result: 'invalid', message: PASSWORD_RESET_MESSAGES.linkInvalid })
      expect(await passwordIs(email, PASSWORD)).toBe(true)
    })

    it('AC-8 · refuses a weak password without changing it', async () => {
      // Arrange
      const email = await createUser()
      const token = await requestLink(email)

      // Act
      const response = await reset(token, 'fraca')

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ password: SIGN_UP_MESSAGES.password })
      expect(await passwordIs(email, PASSWORD)).toBe(true)
    })

    it('AC-8 · the link keeps working after a weak password', async () => {
      // Arrange
      const email = await createUser()
      const token = await requestLink(email)
      await reset(token, 'fraca').expect(400)

      // Act
      const response = await reset(token)

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-8 · refuses two different passwords', async () => {
      // Arrange
      const email = await createUser()
      const token = await requestLink(email)

      // Act
      const response = await reset(token, NEW_PASSWORD, 'Outra#Senha2026')

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ confirmation: PASSWORD_RESET_MESSAGES.mismatch })
      expect(await passwordIs(email, PASSWORD)).toBe(true)
    })

    it('AC-11 · no answer or log line carries the password, its hash, the token or the e-mail', async () => {
      // Arrange
      const email = await createUser()
      t.logger.lines.length = 0
      const asked = await forgot(email)
      const token = t.mail.lastLinkTo(email, 'reset-password')

      // Act
      const response = await reset(token)

      // Assert
      const { passwordHash } = await userOf(email)
      const bodies = JSON.stringify(response.body) + JSON.stringify(asked.body)
      for (const secret of [NEW_PASSWORD, passwordHash, token]) expect(bodies).not.toContain(secret)
      const logs = t.logger.lines.join('\n')
      for (const secret of [NEW_PASSWORD, token, email]) expect(logs).not.toContain(secret)
    })
  })
})
