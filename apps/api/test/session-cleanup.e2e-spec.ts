import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { SessionCleanupService } from '../src/auth/session-cleanup.service'
import { hashToken } from '../src/auth/tokens'
import { PlatformAdmin, platformAdmin } from './support/platform-admin'
import { Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const MINUTE = 60_000

// #102 · Clean up ended and expired sessions (needs the database from docker-compose.yml)
describe('session cleanup', () => {
  let t: TestApp
  let owner: Psychologist
  let admin: PlatformAdmin
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
    // Her sign-in leaves a session in use, the last of the account
    owner = await signedInPsychologist(t, created)
    admin = await platformAdmin(t, created)
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  interface Ages {
    created: number
    used: number
    ended?: number
  }

  /** A session with a replaced token and the current one; the ages say how long ago each thing happened. */
  async function addSession(of: { userId: string; accountId?: string }, ages: Ages) {
    const ago = (ms: number) => new Date(Date.now() - ms)
    const token = randomUUID()
    const session = await t.prisma.session.create({
      data: {
        userId: of.userId,
        accountId: of.accountId,
        createdAt: ago(ages.created),
        lastUsedAt: ago(ages.used),
        endedAt: ages.ended === undefined ? null : ago(ages.ended),
        refreshTokens: { create: [{ tokenHash: hashToken(randomUUID()), replacedAt: ago(ages.used) }, { tokenHash: hashToken(token) }] },
      },
    })
    return { id: session.id, token }
  }

  function clean() {
    return t.app.get(SessionCleanupService).clean()
  }

  async function stored(sessionId: string) {
    const [sessions, tokens] = await Promise.all([
      t.prisma.session.count({ where: { id: sessionId } }),
      t.prisma.refreshToken.count({ where: { sessionId } }),
    ])
    return { sessions, tokens }
  }

  function refresh(token: string) {
    return request(t.app.getHttpServer()).post('/api/auth/refresh').set('Cookie', `favo_refresh=${token}`)
  }

  it.each([
    ['ended', { created: 31 * DAY, used: 30 * DAY + MINUTE, ended: 30 * DAY + MINUTE }],
    ['expired without use', { created: 31 * DAY, used: 30 * DAY + 12 * HOUR + MINUTE }],
    ['expired 30 days after the sign-in', { created: 60 * DAY + MINUTE, used: 30 * DAY + MINUTE }],
  ])('removes a session %s for more than 30 days, with its tokens', async (_, ages) => {
    // Arrange
    const { id } = await addSession(owner, ages)

    // Act
    await clean()

    // Assert
    expect(await stored(id)).toEqual({ sessions: 0, tokens: 0 })
  })

  it.each([
    ['ended', { created: 31 * DAY, used: 30 * DAY - MINUTE, ended: 30 * DAY - MINUTE }],
    ['expired without use', { created: 31 * DAY, used: 30 * DAY + 12 * HOUR - MINUTE }],
    ['expired 30 days after the sign-in', { created: 60 * DAY - MINUTE, used: 30 * DAY + MINUTE }],
  ])('keeps a session %s for less than 30 days, with its tokens', async (_, ages) => {
    // Arrange
    const { id } = await addSession(owner, ages)

    // Act
    await clean()

    // Assert
    expect(await stored(id)).toEqual({ sessions: 1, tokens: 2 })
  })

  it('keeps an active session working, even one about to expire', async () => {
    // Arrange
    const { token } = await addSession(owner, { created: 30 * DAY - HOUR, used: 11 * HOUR })
    await clean()

    // Act
    const response = await refresh(token)

    // Assert
    expect(response.status).toBe(200)
  })

  it('refuses the token of a removed session as an expired one', async () => {
    // Arrange
    const { token } = await addSession(owner, { created: 90 * DAY, used: 80 * DAY, ended: 80 * DAY })
    await clean()

    // Act
    const response = await refresh(token)

    // Assert
    expect(response.status).toBe(401)
    expect(response.body).toMatchObject({ reason: 'session-expired' })
  })

  it('keeps the last access of an account away for long, without the tokens of its last session', async () => {
    // Arrange
    const away = await signedInPsychologist(t, created)
    await t.prisma.session.deleteMany({ where: { accountId: away.accountId } })
    const older = await addSession(away, { created: 95 * DAY, used: 95 * DAY })
    const last = await addSession(away, { created: 90 * DAY, used: 90 * DAY })
    const { lastUsedAt } = await t.prisma.session.findUniqueOrThrow({ where: { id: last.id } })

    // Act
    await clean()

    // Assert
    expect(await stored(older.id)).toEqual({ sessions: 0, tokens: 0 })
    expect(await stored(last.id)).toEqual({ sessions: 1, tokens: 0 })
    const { email } = await t.prisma.user.findUniqueOrThrow({ where: { id: away.userId } })
    const { body } = await admin.accounts({ search: email }).expect(200)
    expect(body.accounts).toMatchObject([{ id: away.accountId, lastAccessAt: lastUsedAt.toISOString() }])
  })

  it('removes the finished sessions of a platform admin, who has no account', async () => {
    // Arrange
    const { id } = await addSession({ userId: admin.userId }, { created: 90 * DAY, used: 90 * DAY })

    // Act
    await clean()

    // Assert
    expect(await stored(id)).toEqual({ sessions: 0, tokens: 0 })
  })
})
