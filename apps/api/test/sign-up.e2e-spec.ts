import { AUTH_MESSAGES, SIGN_UP_MESSAGES, TERMS_VERSION, TOO_MANY_ATTEMPTS } from '@favo/shared'
import { createHash } from 'node:crypto'
import request from 'supertest'
import { createTestApp, deleteUsers, fakeCrp, fakeEmail, fakeIp, TestApp } from './support/test-app'

// SPEC-001 · Create an account and confirm the e-mail (needs the database from docker-compose.yml)
describe('sign-up and e-mail confirmation', () => {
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

  function signUpData(overrides: Record<string, unknown> = {}) {
    const data = {
      name: 'Ana Souza',
      crp: fakeCrp(),
      email: fakeEmail(),
      password: 'Segura#2026',
      acceptedTerms: true,
      ...overrides,
    }
    created.push(String(data.email).trim().toLowerCase())
    return data
  }

  function post(path: string, body: object, ip = fakeIp()) {
    return request(t.app.getHttpServer()).post(path).set('X-Forwarded-For', ip).send(body)
  }

  async function signUp(overrides: Record<string, unknown> = {}) {
    const data = signUpData(overrides)
    await post('/api/auth/sign-up', data).expect(201)
    return data
  }

  function findUser(email: string) {
    return t.prisma.user.findUnique({
      where: { email },
      include: { memberships: { include: { account: true } }, confirmationTokens: true },
    })
  }

  describe('POST /api/auth/sign-up', () => {
    it('AC-1 · answers 201 with the message that the link was sent', async () => {
      // Arrange
      const data = signUpData()

      // Act
      const response = await post('/api/auth/sign-up', data)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.signUpSent(data.email) })
    })

    it('AC-2 · stores the user with a hashed password and an account she owns', async () => {
      // Arrange
      const data = signUpData({ name: '  Ana Souza  ' })

      // Act
      await post('/api/auth/sign-up', data)

      // Assert
      const user = await findUser(data.email)
      expect(user).toMatchObject({
        name: 'Ana Souza',
        crp: data.crp,
        emailConfirmedAt: null,
        termsVersion: TERMS_VERSION,
        active: true,
      })
      expect(user?.passwordHash).toMatch(/^\$argon2id\$/)
      expect(user?.termsAcceptedAt).toBeInstanceOf(Date)
      expect(user?.memberships).toHaveLength(1)
      expect(user?.memberships[0]).toMatchObject({ role: 'owner', account: { name: 'Ana Souza', active: true } })
    })

    it('AC-3 · sends the confirmation e-mail with a 24-hour link whose token is stored only as a hash', async () => {
      // Arrange
      const data = signUpData()

      // Act
      await post('/api/auth/sign-up', data)

      // Assert
      const [message] = t.mail.to(data.email)
      expect(message.subject).toBe('Confirme seu e-mail no Favo')
      const token = t.mail.lastLinkTo(data.email)
      const user = await findUser(data.email)
      const [stored] = user!.confirmationTokens
      expect(stored.tokenHash).toBe(createHash('sha256').update(token).digest('hex'))
      expect(stored.tokenHash).not.toContain(token)
      const hours = (stored.expiresAt.getTime() - stored.createdAt.getTime()) / 3_600_000
      expect(hours).toBeCloseTo(24, 1)
    })

    it('AC-8 · answers like a new sign-up and warns the owner of a confirmed e-mail already registered', async () => {
      // Arrange
      const existing = await signUp()
      const token = t.mail.lastLinkTo(existing.email)
      await post('/api/auth/confirm-email', { token }).expect(200)

      // Act
      const response = await post('/api/auth/sign-up', signUpData({ email: existing.email, name: 'Outra Pessoa' }))

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.signUpSent(existing.email) })
      expect(await t.prisma.user.count({ where: { email: existing.email } })).toBe(1)
      expect(t.mail.to(existing.email).at(-1)?.subject).toBe('Alguém tentou criar uma conta com seu e-mail')
    })

    it('AC-8 · sends a new link, and voids the earlier one, to an unconfirmed e-mail already registered', async () => {
      // Arrange
      const existing = await signUp()
      const firstToken = t.mail.lastLinkTo(existing.email)

      // Act
      const response = await post('/api/auth/sign-up', signUpData({ email: existing.email }))

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.signUpSent(existing.email) })
      expect(await t.prisma.user.count({ where: { email: existing.email } })).toBe(1)
      const secondToken = t.mail.lastLinkTo(existing.email)
      expect(secondToken).not.toBe(firstToken)
      await post('/api/auth/confirm-email', { token: firstToken }).expect(400)
    })

    it('AC-9 · rejects a CRP already registered with 409 and creates nothing', async () => {
      // Arrange
      const existing = await signUp()
      const data = signUpData({ crp: existing.crp })

      // Act
      const response = await post('/api/auth/sign-up', data)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({
        message: SIGN_UP_MESSAGES.crpTaken,
        fields: { crp: SIGN_UP_MESSAGES.crpTaken },
      })
      expect(await findUser(data.email)).toBeNull()
    })

    it('AC-10 · stores the e-mail without spaces and in lowercase, and treats other capitals as the same address', async () => {
      // Arrange
      const email = fakeEmail()
      created.push(email)
      await signUp({ email: ` ${email.toUpperCase()} ` })

      // Act
      const response = await post('/api/auth/sign-up', signUpData({ email: email.replace('teste', 'TESTE') }))

      // Assert
      expect(response.status).toBe(201)
      expect(await t.prisma.user.count({ where: { email } })).toBe(1)
      expect(t.mail.to(email)).toHaveLength(2)
    })

    it('AC-11 · answers 400 with one message per invalid field and creates nothing', async () => {
      // Arrange
      const data = signUpData({ name: 'Al', crp: '25/1234', email: 'ana@', password: 'fraca', acceptedTerms: false })

      // Act
      const response = await post('/api/auth/sign-up', data)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        message: AUTH_MESSAGES.invalidData,
        fields: {
          name: SIGN_UP_MESSAGES.name,
          crp: SIGN_UP_MESSAGES.crp,
          email: SIGN_UP_MESSAGES.email,
          password: SIGN_UP_MESSAGES.password,
          acceptedTerms: SIGN_UP_MESSAGES.acceptedTerms,
        },
      })
      expect(await t.prisma.user.count({ where: { crp: '25/1234' } })).toBe(0)
    })

    it('AC-12 · answers 429 to the sixth sign-up or resend from the same IP in 15 minutes', async () => {
      // Arrange
      const ip = fakeIp()
      for (let i = 0; i < 3; i++) await post('/api/auth/sign-up', signUpData(), ip).expect(201)
      for (let i = 0; i < 2; i++) await post('/api/auth/resend-confirmation', { email: fakeEmail() }, ip).expect(200)
      const data = signUpData()

      // Act
      const response = await post('/api/auth/sign-up', data, ip)

      // Assert
      expect(response.status).toBe(429)
      expect(response.body).toEqual({ message: TOO_MANY_ATTEMPTS })
      expect(await findUser(data.email)).toBeNull()
    })

    it('AC-13 · creates the user even when the e-mail service fails, and logs it without the address', async () => {
      // Arrange
      const data = signUpData()
      t.mail.failing = true

      // Act
      const response = await post('/api/auth/sign-up', data)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.signUpSent(data.email) })
      expect(await findUser(data.email)).not.toBeNull()
      const failure = t.logger.lines.filter((line) => line.includes('confirmation e-mail'))
      expect(failure.length).toBeGreaterThan(0)
      expect(failure.join('\n')).not.toContain(data.email)
    })
  })

  describe('POST /api/auth/confirm-email', () => {
    it('AC-4 · confirms the e-mail and voids the link', async () => {
      // Arrange
      const data = await signUp()
      const token = t.mail.lastLinkTo(data.email)

      // Act
      const response = await post('/api/auth/confirm-email', { token })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ result: 'confirmed', message: AUTH_MESSAGES.emailConfirmed })
      expect((await findUser(data.email))?.emailConfirmedAt).toBeInstanceOf(Date)
      const again = await post('/api/auth/confirm-email', { token })
      expect(again.body.result).toBe('invalid')
    })

    it('AC-5 · answers that a link older than 24 hours expired and does not confirm the e-mail', async () => {
      // Arrange
      const data = await signUp()
      const token = t.mail.lastLinkTo(data.email)
      const user = await findUser(data.email)
      await t.prisma.emailConfirmationToken.updateMany({
        where: { userId: user!.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      })

      // Act
      const response = await post('/api/auth/confirm-email', { token })

      // Assert
      expect(response.status).toBe(410)
      expect(response.body).toEqual({ result: 'expired', message: AUTH_MESSAGES.linkExpired })
      expect((await findUser(data.email))?.emailConfirmedAt).toBeNull()
    })

    it('AC-6 · answers that a token that does not exist is not valid', async () => {
      // Act
      const response = await post('/api/auth/confirm-email', { token: 'nao-existe' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ result: 'invalid', message: AUTH_MESSAGES.linkInvalid })
    })
  })

  describe('POST /api/auth/resend-confirmation', () => {
    it('AC-7 · sends a new link to an unconfirmed user and voids every earlier one', async () => {
      // Arrange
      const data = await signUp()
      const firstToken = t.mail.lastLinkTo(data.email)

      // Act
      const response = await post('/api/auth/resend-confirmation', { email: ` ${data.email.toUpperCase()}` })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.resendSent(data.email) })
      const secondToken = t.mail.lastLinkTo(data.email)
      expect(secondToken).not.toBe(firstToken)
      expect((await post('/api/auth/confirm-email', { token: firstToken })).body.result).toBe('invalid')
      expect((await post('/api/auth/confirm-email', { token: secondToken })).body.result).toBe('confirmed')
    })

    it('AC-7 · gives the same answer and sends nothing for an e-mail without an account', async () => {
      // Arrange
      const email = fakeEmail()

      // Act
      const response = await post('/api/auth/resend-confirmation', { email })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.resendSent(email) })
      expect(t.mail.to(email)).toHaveLength(0)
    })

    it('AC-7 · sends nothing to an e-mail already confirmed', async () => {
      // Arrange
      const data = await signUp()
      await post('/api/auth/confirm-email', { token: t.mail.lastLinkTo(data.email) }).expect(200)

      // Act
      const response = await post('/api/auth/resend-confirmation', { email: data.email })

      // Assert
      expect(response.status).toBe(200)
      expect(t.mail.to(data.email)).toHaveLength(1)
    })

    it('AC-13 · sends the link on a later resend after the e-mail service failed at the sign-up', async () => {
      // Arrange
      t.mail.failing = true
      const data = await signUp()
      t.mail.failing = false

      // Act
      await post('/api/auth/resend-confirmation', { email: data.email })

      // Assert
      const token = t.mail.lastLinkTo(data.email)
      expect((await post('/api/auth/confirm-email', { token })).body.result).toBe('confirmed')
    })
  })

  it('AC-14 · no response or log line carries the password, its hash, the token, the CRP or the e-mail', async () => {
    // Arrange
    const data = signUpData()
    const responses: string[] = []
    t.logger.lines.length = 0

    // Act
    responses.push(JSON.stringify((await post('/api/auth/sign-up', data)).body))
    const token = t.mail.lastLinkTo(data.email)
    responses.push(JSON.stringify((await post('/api/auth/resend-confirmation', { email: data.email })).body))
    t.mail.failing = true
    responses.push(JSON.stringify((await post('/api/auth/resend-confirmation', { email: data.email })).body))
    responses.push(JSON.stringify((await post('/api/auth/confirm-email', { token: t.mail.lastLinkTo(data.email) })).body))
    responses.push(JSON.stringify((await post('/api/auth/sign-up', { ...data, name: 'Outra Pessoa' })).body))

    // Assert
    const user = await findUser(data.email)
    const output = responses.join('\n')
    for (const secret of [data.password, user!.passwordHash, token]) expect(output).not.toContain(secret)
    const logs = t.logger.lines.join('\n')
    expect(logs).not.toBe('')
    for (const secret of [data.password, user!.passwordHash, token, data.crp, data.email]) {
      expect(logs).not.toContain(secret)
    }
  })
})
