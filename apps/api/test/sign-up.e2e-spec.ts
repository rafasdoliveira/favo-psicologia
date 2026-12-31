import { AUTH_MESSAGES, SIGN_UP_MESSAGES, TERMS_VERSION, TOO_MANY_ATTEMPTS } from '@favo/shared'
import { createHash, randomUUID } from 'node:crypto'
import request from 'supertest'
import { SignUpService } from '../src/auth/sign-up.service'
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
      acceptedTerms: true, features: { seesPatients: true, subletsRooms: false },
      ...overrides,
    }
    created.push(String(data.email).trim().toLowerCase())
    return data
  }

  function post(path: string, body: object, ip = fakeIp()) {
    return request(t.app.getHttpServer()).post(path).set('X-Forwarded-For', ip).send(body)
  }

  /** Asks for a new link and waits for the work the answer does not wait for (AC-7). */
  async function resend(email: string, ip = fakeIp()) {
    const response = await post('/api/auth/resend-confirmation', { email }, ip)
    await t.app.get(SignUpService).whenIdle()
    return response
  }

  async function signUp(overrides: Record<string, unknown> = {}) {
    const data = signUpData(overrides)
    await post('/api/auth/sign-up', data).expect(201)
    return data
  }

  async function signUpConfirmed() {
    const data = await signUp()
    await post('/api/auth/confirm-email', { token: t.mail.lastLinkTo(data.email) }).expect(200)
    return data
  }

  function findUser(email: string) {
    return t.prisma.user.findUnique({
      where: { email },
      include: { memberships: { include: { account: true } }, confirmationTokens: true },
    })
  }

  async function isUsable(token: string) {
    const stored = await t.prisma.emailConfirmationToken.findUnique({
      where: { tokenHash: createHash('sha256').update(token).digest('hex') },
    })
    return Boolean(stored && !stored.usedAt && stored.expiresAt > new Date())
  }

  /** A name no other test uses, to count the accounts created with it while other suites run. */
  function uniqueName() {
    return `Pessoa ${randomUUID().slice(0, 8)}`
  }

  function expectNoSecrets(text: string, secrets: string[]) {
    for (const secret of secrets) expect(text).not.toContain(secret)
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
      const existing = await signUpConfirmed()
      const name = uniqueName()

      // Act
      const response = await post('/api/auth/sign-up', signUpData({ email: existing.email, name }))
      await t.app.get(SignUpService).whenIdle()

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.signUpSent(existing.email) })
      expect(await t.prisma.user.count({ where: { email: existing.email } })).toBe(1)
      expect(await t.prisma.account.count({ where: { name } })).toBe(0)
      expect(t.mail.to(existing.email).at(-1)?.subject).toBe('Alguém tentou criar uma conta com seu e-mail')
    })

    it('AC-8 · sends a new link, and voids the earlier one, to an unconfirmed e-mail already registered', async () => {
      // Arrange
      const existing = await signUp()
      const firstToken = t.mail.lastLinkTo(existing.email)
      const name = uniqueName()

      // Act
      const response = await post('/api/auth/sign-up', signUpData({ email: existing.email, name }))
      await t.app.get(SignUpService).whenIdle()

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.signUpSent(existing.email) })
      expect(await t.prisma.user.count({ where: { email: existing.email } })).toBe(1)
      expect(await t.prisma.account.count({ where: { name } })).toBe(0)
      const secondToken = t.mail.lastLinkTo(existing.email)
      expect(secondToken).not.toBe(firstToken)
      expect(await isUsable(firstToken)).toBe(false)
      expect(await isUsable(secondToken)).toBe(true)
    })

    it('AC-9 · rejects a CRP already registered with 409 and creates nothing', async () => {
      // Arrange
      const existing = await signUp()
      const name = uniqueName()
      const data = signUpData({ crp: existing.crp, name })

      // Act
      const response = await post('/api/auth/sign-up', data)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({
        message: SIGN_UP_MESSAGES.crpTaken,
        fields: { crp: SIGN_UP_MESSAGES.crpTaken },
      })
      expect(await findUser(data.email)).toBeNull()
      expect(await t.prisma.account.count({ where: { name } })).toBe(0)
    })

    it('AC-9 · answers a taken CRP the same way whether the e-mail is registered or not', async () => {
      // Arrange
      const existing = await signUp()
      const other = await signUp()

      // Act
      const response = await post('/api/auth/sign-up', signUpData({ email: other.email, crp: existing.crp }))

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(SIGN_UP_MESSAGES.crpTaken)
    })

    it('AC-9 · treats the same CRP with leading zeros as already registered, and keeps it as typed', async () => {
      // Arrange
      const [region, number] = fakeCrp().split('/')
      const existing = await signUp({ crp: `${region}/00${number.slice(0, 4)}` })
      const data = signUpData({ crp: `${region}/${number.slice(0, 4)}` })

      // Act
      const response = await post('/api/auth/sign-up', data)

      // Assert
      expect(response.status).toBe(409)
      expect((await findUser(existing.email))?.crp).toBe(existing.crp)
    })

    it('AC-10 · stores the e-mail without spaces and in lowercase', async () => {
      // Arrange
      const email = fakeEmail()
      const data = signUpData({ email: ` ${email.toUpperCase()} ` })

      // Act
      await post('/api/auth/sign-up', data)

      // Assert
      expect(await t.prisma.user.count({ where: { email } })).toBe(1)
    })

    it('AC-10 · treats the same address with other capitals as already registered', async () => {
      // Arrange
      const existing = await signUp()

      // Act
      const response = await post('/api/auth/sign-up', signUpData({ email: existing.email.replace('teste', 'TESTE') }))
      await t.app.get(SignUpService).whenIdle()

      // Assert
      expect(response.status).toBe(201)
      expect(await t.prisma.user.count({ where: { email: existing.email } })).toBe(1)
      expect(t.mail.to(existing.email)).toHaveLength(2)
    })

    it('AC-11 · answers 400 with one message per invalid field and creates nothing', async () => {
      // Arrange
      const name = 'Al'
      const data = signUpData({ name, crp: '25/1234', email: 'ana@', password: 'fraca', acceptedTerms: false })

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
      expect(await t.prisma.account.count({ where: { name } })).toBe(0)
    })

    it('AC-12 · answers 429 to the sixth sign-up or resend from the same IP in 15 minutes', async () => {
      // Arrange
      const ip = fakeIp()
      for (let i = 0; i < 3; i++) await post('/api/auth/sign-up', signUpData(), ip).expect(201)
      for (let i = 0; i < 2; i++) {
        const answer = await resend(fakeEmail(), ip)
        // The resends must have counted, or the test would not prove the shared counter
        if (answer.status !== 200) throw new Error(`resend answered ${answer.status}`)
      }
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

    it('AC-14 · the answer and the log of a sign-up carry no password, hash, token, CRP or e-mail', async () => {
      // Arrange
      const data = signUpData()
      t.mail.failing = true
      t.logger.lines.length = 0

      // Act
      const response = await post('/api/auth/sign-up', data)

      // Assert
      const user = await findUser(data.email)
      const [stored] = user!.confirmationTokens
      expectNoSecrets(JSON.stringify(response.body), [data.password, user!.passwordHash!, stored.tokenHash])
      const logs = t.logger.lines.join('\n')
      expect(logs).not.toBe('')
      expectNoSecrets(logs, [data.password, user!.passwordHash!, stored.tokenHash, data.crp, data.email])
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
      expect(await isUsable(token)).toBe(false)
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

    it('AC-6 · answers that a link already used is not valid', async () => {
      // Arrange
      const data = await signUp()
      const token = t.mail.lastLinkTo(data.email)
      await post('/api/auth/confirm-email', { token }).expect(200)

      // Act
      const response = await post('/api/auth/confirm-email', { token })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ result: 'invalid', message: AUTH_MESSAGES.linkInvalid })
    })

    it('AC-6 · answers that a token that does not exist is not valid', async () => {
      // Act
      const response = await post('/api/auth/confirm-email', { token: 'nao-existe' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ result: 'invalid', message: AUTH_MESSAGES.linkInvalid })
    })

    it('AC-14 · the answer and the log of a confirmation carry no token or e-mail', async () => {
      // Arrange
      const data = await signUp()
      const token = t.mail.lastLinkTo(data.email)
      t.logger.lines.length = 0

      // Act
      const response = await post('/api/auth/confirm-email', { token })

      // Assert
      expectNoSecrets(JSON.stringify(response.body), [token])
      expectNoSecrets(t.logger.lines.join('\n'), [token, data.email])
    })
  })

  describe('POST /api/auth/resend-confirmation', () => {
    it('AC-7 · sends a new link to an unconfirmed user and voids every earlier one', async () => {
      // Arrange
      const data = await signUp()
      const firstToken = t.mail.lastLinkTo(data.email)

      // Act
      const response = await resend(` ${data.email.toUpperCase()}`)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.resendSent(data.email) })
      const secondToken = t.mail.lastLinkTo(data.email)
      expect(secondToken).not.toBe(firstToken)
      expect(await isUsable(firstToken)).toBe(false)
      expect(await isUsable(secondToken)).toBe(true)
    })

    it('AC-7 · leaves a single valid link when several resends arrive together', async () => {
      // Arrange
      const data = await signUp()
      const user = await findUser(data.email)

      // Act
      await Promise.all(Array.from({ length: 4 }, () => post('/api/auth/resend-confirmation', { email: data.email })))
      await t.app.get(SignUpService).whenIdle()

      // Assert
      const valid = await t.prisma.emailConfirmationToken.count({ where: { userId: user!.id, usedAt: null } })
      expect(valid).toBe(1)
    })

    it('AC-7 · gives the same answer and sends nothing for an e-mail without an account', async () => {
      // Arrange
      const email = fakeEmail()

      // Act
      const response = await resend(email)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.resendSent(email) })
      expect(t.mail.to(email)).toHaveLength(0)
    })

    it('AC-7 · sends nothing to an e-mail already confirmed', async () => {
      // Arrange
      const data = await signUpConfirmed()

      // Act
      const response = await resend(data.email)

      // Assert
      expect(response.status).toBe(200)
      expect(t.mail.to(data.email)).toHaveLength(1)
    })

    it('AC-13 · sends a usable link on a later resend after the e-mail service failed at the sign-up', async () => {
      // Arrange
      t.mail.failing = true
      const data = await signUp()
      t.mail.failing = false

      // Act
      await resend(data.email)

      // Assert
      expect(await isUsable(t.mail.lastLinkTo(data.email))).toBe(true)
    })

    it('AC-14 · the answer and the log of a resend carry no token or e-mail', async () => {
      // Arrange
      const data = await signUp()
      t.mail.failing = true
      t.logger.lines.length = 0

      // Act
      const response = await resend(data.email)

      // Assert
      const user = await findUser(data.email)
      const hashes = user!.confirmationTokens.map((token) => token.tokenHash)
      expectNoSecrets(JSON.stringify(response.body), hashes)
      const logs = t.logger.lines.join('\n')
      expect(logs).not.toBe('')
      expectNoSecrets(logs, [...hashes, data.email])
    })
  })
})
