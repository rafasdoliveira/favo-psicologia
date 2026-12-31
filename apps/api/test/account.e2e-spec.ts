import { ACCOUNT_MESSAGES, AUTH_MESSAGES, PASSWORD_RESET_MESSAGES, SESSION_MESSAGES, SIGN_UP_MESSAGES } from '@favo/shared'
import { JwtService } from '@nestjs/jwt'
import { hash, verify } from '@node-rs/argon2'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { PasswordChangeService } from '../src/auth/password-change.service'
import { lockUser, PasswordResetService } from '../src/auth/password-reset.service'
import { ACCESS_TOKEN_TYPE } from '../src/auth/session.service'
import { platformAdmin, post, signIn } from './support/platform-admin'
import { createTestApp, deleteUsers, fakeCrp, fakeEmail, TestApp } from './support/test-app'

const fakePassword = () => `Aa1#${randomUUID()}`
const PASSWORD = fakePassword()
const NEW_PASSWORD = fakePassword()
/** Neither the current one nor the new one. */
const OTHER_PASSWORD = fakePassword()
const CHANGED_EMAIL = 'Sua senha do Favo foi alterada'
const NAMES = { name: 'Ana Souza Lima', accountName: 'Consultório Girassol' }

const ROUTES = [
  ['get', '/api/account'],
  ['put', '/api/account'],
  ['put', '/api/account/password'],
] as const

// SPEC-018 · See and update my account (needs the database from docker-compose.yml)
describe('my account', () => {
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

  async function psychologist(name = 'Ana Souza') {
    const email = fakeEmail()
    const crp = fakeCrp()
    created.push(email)
    await post(t, '/api/auth/sign-up', { name, crp, email, password: PASSWORD, acceptedTerms: true, features: { seesPatients: true, subletsRooms: false } }).expect(201)
    await post(t, '/api/auth/confirm-email', { token: t.mail.lastLinkTo(email) }).expect(200)
    const session = await signIn(t, email, PASSWORD)
    const { accountId } = await t.prisma.membership.findFirstOrThrow({ where: { userId: session.userId } })
    return { ...session, email, crp, accountId, ...accountRoutes(session.as) }
  }

  function accountRoutes(as: Awaited<ReturnType<typeof signIn>>['as']) {
    return {
      read: () => as('get', '/api/account'),
      update: (body: object) => as('put', '/api/account').send(body),
      changePassword: (body: object = {}) =>
        as('put', '/api/account/password').send({ currentPassword: PASSWORD, password: NEW_PASSWORD, confirmation: NEW_PASSWORD, ...body }),
    }
  }

  const stored = (userId: string) =>
    t.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { memberships: { include: { account: true } } } })
  const refresh = (cookie: string) => post(t, '/api/auth/refresh', {}).set('Cookie', cookie)
  const trySignIn = (email: string, password: string) => post(t, '/api/auth/sign-in', { email, password })

  describe('see and change the data', () => {
    it('AC-1 · answers what was registered on the sign-up', async () => {
      // Arrange
      const ana = await psychologist()
      const { memberships } = await stored(ana.userId)

      // Act
      const response = await ana.read()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        name: 'Ana Souza',
        email: ana.email,
        crp: ana.crp,
        accountName: 'Ana Souza',
        role: 'owner',
        createdAt: memberships[0].account.createdAt.toISOString(),
        termsAcceptedAt: expect.any(String),
        termsVersion: expect.any(String),
        document: null,
        features: { seesPatients: true, subletsRooms: false },
      })
    })

    it('AC-3 · answers when and which version of the terms were accepted', async () => {
      // Arrange
      const ana = await psychologist()
      const { termsAcceptedAt, termsVersion } = await stored(ana.userId)

      // Act
      const response = await ana.read()

      // Assert
      expect(response.body).toMatchObject({ termsAcceptedAt: termsAcceptedAt!.toISOString(), termsVersion })
    })

    it('AC-5 · changes her name and the name of the account', async () => {
      // Arrange
      const ana = await psychologist()

      // Act
      const response = await ana.update(NAMES)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ ...NAMES, email: ana.email, crp: ana.crp })
      const user = await stored(ana.userId)
      expect([user.name, user.memberships[0].account.name]).toEqual([NAMES.name, NAMES.accountName])
    })

    it.each([
      ['finds the account by the new name', 'consultorio girassol', 1],
      ['no longer finds it by the old name', 'clinica acucena', 0],
    ])('AC-6 · the platform admin %s', async (_, search, found) => {
      // Arrange
      const mark = randomUUID()
      const ana = await psychologist()
      const admin = await platformAdmin(t, created)
      await ana.update({ ...NAMES, accountName: `Clínica Açucena ${mark}` }).expect(200)
      await ana.update({ ...NAMES, accountName: `Consultório Girassol ${mark}` }).expect(200)

      // Act
      const response = await admin.accounts({ search: `${search} ${mark}` })

      // Assert
      expect(response.body.accounts.map((account: { id: string }) => account.id)).toEqual(found ? [ana.accountId] : [])
    })

    it('AC-7 · refuses names out of the limits and changes nothing', async () => {
      // Arrange
      const ana = await psychologist()

      // Act
      const response = await ana.update({ name: ' Al ', accountName: 'a'.repeat(201) })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        message: AUTH_MESSAGES.invalidData,
        fields: { name: SIGN_UP_MESSAGES.name, accountName: ACCOUNT_MESSAGES.accountName },
      })
      expect((await stored(ana.userId)).name).toBe('Ana Souza')
    })

    it('AC-8 · ignores an e-mail and a CRP', async () => {
      // Arrange
      const ana = await psychologist()

      // Act
      await ana.update({ ...NAMES, email: fakeEmail(), crp: '06/1234' }).expect(200)

      // Assert
      expect(await stored(ana.userId)).toMatchObject({ name: NAMES.name, email: ana.email, crp: ana.crp })
    })

    it('AC-19 · changes nothing of someone else, even with their ids in the body', async () => {
      // Arrange
      const [ana, bia] = [await psychologist(), await psychologist('Bia Reis')]
      const before = await stored(bia.userId)

      // Act
      await ana.update({ ...NAMES, id: bia.userId, userId: bia.userId, accountId: bia.accountId }).expect(200)

      // Assert
      expect(await stored(bia.userId)).toEqual(before)
    })

    describe('a member who is not the owner', () => {
      /** Bia as a member of the account of Ana, with the token its sign-in would give. */
      async function member() {
        const ana = await psychologist()
        const bia = await psychologist('Bia Reis')
        await t.prisma.membership.create({ data: { userId: bia.userId, accountId: ana.accountId, role: 'member' } })
        const token = t.app
          .get(JwtService, { strict: false })
          .sign({ sub: bia.userId, acc: ana.accountId, sid: randomUUID(), typ: ACCESS_TOKEN_TYPE })
        const as: typeof bia.as = (method, path) => request(t.app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`)
        return { ana, bia, ...accountRoutes(as) }
      }

      it('AC-9 · does not rename the account', async () => {
        // Arrange
        const { ana, bia, update } = await member()

        // Act
        const response = await update(NAMES)

        // Assert
        expect(response.status).toBe(403)
        expect(response.body).toEqual({ message: SESSION_MESSAGES.noAccess })
        expect((await stored(ana.userId)).memberships[0].account.name).toBe('Ana Souza')
        expect((await stored(bia.userId)).name).toBe('Bia Reis')
      })

      it('AC-9 · corrects her own name', async () => {
        // Arrange
        const { bia, update } = await member()

        // Act
        const response = await update({ name: 'Bia Reis Prado', accountName: 'Ana Souza' })

        // Assert
        expect(response.status).toBe(200)
        expect(response.body).toMatchObject({ name: 'Bia Reis Prado', accountName: 'Ana Souza', role: 'member' })
        expect((await stored(bia.userId)).name).toBe('Bia Reis Prado')
      })
    })
  })

  describe('change the password', () => {
    it.each([
      ['the new password signs in', NEW_PASSWORD, 200],
      ['the old password no longer signs in', PASSWORD, 401],
    ])('AC-10 · after the change, %s', async (_, password, status) => {
      // Arrange
      const ana = await psychologist()
      await ana.changePassword().expect(204)

      // Act
      const response = await trySignIn(ana.email, password)

      // Assert
      expect(response.status).toBe(status)
    })

    it('AC-10 · keeps the session that changed it', async () => {
      // Arrange
      const ana = await psychologist()
      await ana.changePassword().expect(204)

      // Act
      const response = await refresh(ana.cookie)

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-11 · ends the other sessions', async () => {
      // Arrange
      const ana = await psychologist()
      const other = await signIn(t, ana.email, PASSWORD)
      await ana.changePassword().expect(204)

      // Act
      const response = await refresh(other.cookie)

      // Assert
      expect(response.status).toBe(401)
    })

    it('AC-11 · voids the reset links still valid', async () => {
      // Arrange
      const ana = await psychologist()
      await post(t, '/api/auth/forgot-password', { email: ana.email }).expect(200)
      await t.app.get(PasswordResetService).whenIdle()
      const token = t.mail.lastLinkTo(ana.email, 'reset-password')
      await ana.changePassword().expect(204)

      // Act
      const response = await post(t, '/api/auth/reset-password', { token, password: OTHER_PASSWORD, confirmation: OTHER_PASSWORD })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.message).toBe(PASSWORD_RESET_MESSAGES.linkInvalid)
    })

    /** Runs the request while another change holds the user, so its password is checked before and used after that change. */
    async function duringAnotherChange(userId: string, send: () => PromiseLike<request.Response>) {
      const passwordHash = await hash(fakePassword())
      return t.prisma.$transaction(async (tx) => {
        await lockUser(tx, userId)
        const answer = Promise.resolve(send())
        // Enough to check the password and stop at the lock
        await new Promise((resolve) => setTimeout(resolve, 1000))
        await tx.user.update({ where: { id: userId }, data: { passwordHash } })
        return { answer }
      })
    }

    it('AC-11 · a sign-in with the old password that overlaps the change opens no session', async () => {
      // Arrange
      const ana = await psychologist()

      // Act
      const { answer } = await duringAnotherChange(ana.userId, () => trySignIn(ana.email, PASSWORD))

      // Assert
      expect((await answer).status).toBe(401)
      expect(await t.prisma.session.count({ where: { userId: ana.userId } })).toBe(1)
    })

    it('AC-13 · a change that overlaps another is refused, since the current password is no longer that one', async () => {
      // Arrange
      const ana = await psychologist()

      // Act
      const { answer } = await duringAnotherChange(ana.userId, () => ana.changePassword())

      // Assert
      expect((await answer).body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { currentPassword: ACCOUNT_MESSAGES.wrongPassword } })
    })

    it('AC-19 · leaves the sessions and the password of someone else alone', async () => {
      // Arrange
      const [ana, bia] = [await psychologist(), await psychologist('Bia Reis')]
      const state = () => t.prisma.user.findUniqueOrThrow({ where: { id: bia.userId }, include: { sessions: true } })
      const before = await state()

      // Act
      await ana.changePassword().expect(204)

      // Assert
      expect(await state()).toEqual(before)
    })

    it('AC-12 · tells her by e-mail that the password changed', async () => {
      // Arrange
      const ana = await psychologist()

      // Act
      await ana.changePassword().expect(204)

      // Assert
      await t.app.get(PasswordChangeService).whenIdle()
      expect(t.mail.to(ana.email).filter((message) => message.subject === CHANGED_EMAIL)).toHaveLength(1)
    })

    it('AC-12 · a failure of the e-mail service does not undo the change', async () => {
      // Arrange
      const ana = await psychologist()
      t.mail.failing = true

      // Act
      const response = await ana.changePassword()

      // Assert
      await t.app.get(PasswordChangeService).whenIdle()
      expect(response.status).toBe(204)
      expect(await verify((await stored(ana.userId)).passwordHash!, NEW_PASSWORD)).toBe(true)
    })

    it.each([
      ['AC-13 · a wrong current password', { currentPassword: OTHER_PASSWORD }, { currentPassword: 'A senha atual está incorreta.' }],
      ['AC-14 · a weak password', { password: 'fraca', confirmation: 'fraca' }, { password: SIGN_UP_MESSAGES.password }],
      ['AC-14 · different passwords', { confirmation: OTHER_PASSWORD }, { confirmation: PASSWORD_RESET_MESSAGES.mismatch }],
      ['AC-14 · the current password again', { password: PASSWORD, confirmation: PASSWORD }, { password: ACCOUNT_MESSAGES.samePassword }],
    ])('%s is refused and changes nothing', async (_, body, fields) => {
      // Arrange
      const ana = await psychologist()
      const { passwordHash } = await stored(ana.userId)

      // Act
      const response = await ana.changePassword(body)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields })
      expect((await stored(ana.userId)).passwordHash).toBe(passwordHash)
    })

    it('AC-14 · a request without a body is refused as invalid', async () => {
      // Arrange
      const ana = await psychologist()

      // Act
      const response = await ana.as('put', '/api/account/password')

      // Assert
      expect(response.status).toBe(400)
    })

    it('AC-15 · after 5 wrong current passwords even the right one waits', async () => {
      // Arrange: at the same moment, since a burst must not pass the limit
      const ana = await psychologist()
      const wrong = await Promise.all(Array.from({ length: 6 }, () => ana.changePassword({ currentPassword: OTHER_PASSWORD })))

      // Act
      const response = await ana.changePassword()

      // Assert
      expect(wrong.map(({ status }) => status).sort((a, b) => a - b)).toEqual([400, 400, 400, 400, 400, 429])
      expect(response.status).toBe(429)
      expect(response.body).toEqual({ message: 'Muitas tentativas. Tente novamente em 15 minutos.' })
    })

    it('AC-15 · the wrong current passwords do not block the sign-in', async () => {
      // Arrange
      const ana = await psychologist()
      await Promise.all(Array.from({ length: 6 }, () => ana.changePassword({ currentPassword: OTHER_PASSWORD })))

      // Act
      const response = await trySignIn(ana.email, PASSWORD)

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-15 · the wrong ones of one person do not block another', async () => {
      // Arrange
      const [ana, bia] = [await psychologist(), await psychologist('Bia Reis')]
      await Promise.all(Array.from({ length: 5 }, () => ana.changePassword({ currentPassword: OTHER_PASSWORD })))

      // Act
      const response = await bia.changePassword()

      // Assert
      expect(response.status).toBe(204)
    })

  })

  describe('access and privacy', () => {
    it.each(ROUTES)('AC-18 · answers 401 to %s %s without an access token', async (method, path) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](path).send({})

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it('AC-18 · answers 403 to a platform admin', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)

      // Act
      const answers = await Promise.all(ROUTES.map(([method, path]) => admin.as(method, path).send({})))

      // Assert
      expect(answers.map(({ status, body }) => [status, body])).toEqual(ROUTES.map(() => [403, { message: SESSION_MESSAGES.noAccess }]))
    })

    it('AC-20 · no answer or log line carries the password, and no log line her data', async () => {
      // Arrange
      const ana = await psychologist('Ana Sigilosa')
      const { passwordHash } = await stored(ana.userId)
      t.logger.lines.length = 0
      t.mail.failing = true

      // Act
      const answers = [
        await ana.read(),
        await ana.update({ name: 'Al', accountName: NAMES.accountName }),
        await ana.changePassword({ currentPassword: OTHER_PASSWORD }),
        await ana.changePassword(),
      ]

      // Assert
      await t.app.get(PasswordChangeService).whenIdle()
      const log = t.logger.lines.join('\n')
      const answered = answers.map(({ text }) => text).join('\n')
      for (const secret of [PASSWORD, NEW_PASSWORD, OTHER_PASSWORD, passwordHash!]) expect(log + answered).not.toContain(secret)
      for (const personal of ['Ana Sigilosa', ana.email, ana.crp]) expect(log).not.toContain(personal)
      expect(log).toContain('Failed to send the password-changed e-mail')
    })
  })
})
