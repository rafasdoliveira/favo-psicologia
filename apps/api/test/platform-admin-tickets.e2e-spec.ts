import { AUTH_MESSAGES, SESSION_MESSAGES, SUPPORT_MESSAGES } from '@favo/shared'
import type { PlatformTicketSummary } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { type PlatformAdmin, platformAdmin } from './support/platform-admin'
import { signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const QUESTION = 'A agenda não abre.\n\nDesde ontem.'
const ANSWER = 'Já corrigimos.\n\nTente de novo.'
const NO_ACCESS = { message: SESSION_MESSAGES.noAccess }

// Besides starting the API, the setup creates an admin, with two slow password hashes; the other files run at the same time
const SETUP_TIMEOUT = 30_000

// SPEC-015 · Answer and close support tickets (needs the database from docker-compose.yml)
describe('platform admin and support tickets', () => {
  let t: TestApp
  let admin: PlatformAdmin
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
    admin = await platformAdmin(t, created)
  }, SETUP_TIMEOUT)

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  async function psychologist() {
    const owner = await signedInPsychologist(t, created)
    return { ...owner, email: created.at(-1)! }
  }

  /** A ticket opened by a new psychologist, with its last message at `at` when given. */
  async function ticket(at?: Date, subject = 'Agenda não abre') {
    const owner = await psychologist()
    const id = randomUUID()
    await owner.openTicket({ id, subject, message: QUESTION }).expect(201)
    if (at) await dated(id, at)
    return { owner, id }
  }

  /** Every message, and the ticket, at `at`. */
  async function dated(id: string, at: Date) {
    await t.prisma.supportTicket.update({ where: { id }, data: { createdAt: at, lastMessageAt: at, lastActivityAt: at, waitingSince: at } })
    await t.prisma.supportMessage.updateMany({ where: { ticketId: id }, data: { createdAt: at } })
  }

  async function lastMessageId(id: string) {
    const messages = await t.prisma.supportMessage.findMany({ where: { ticketId: id }, orderBy: { createdAt: 'desc' }, take: 1 })
    return messages[0].id
  }

  /** To the last message, as who read all of them. */
  async function answer(id: string, message: string) {
    return admin.answer(id, { message, lastMessageId: await lastMessageId(id) })
  }

  function stored(id: string) {
    return t.prisma.supportTicket.findUniqueOrThrow({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } })
  }

  /** Only the tickets of this test, in the order of the answer. */
  function mine(body: { tickets: PlatformTicketSummary[] }, ids: string[]) {
    return body.tickets.filter((item) => ids.includes(item.id)).map((item) => item.id)
  }

  async function answered(at?: Date) {
    const opened = await ticket()
    expect((await answer(opened.id, ANSWER)).status).toBe(201)
    if (at) await dated(opened.id, at)
    return opened
  }

  async function closed(at?: Date) {
    const opened = await answered()
    await admin.close(opened.id, { lastMessageId: await lastMessageId(opened.id) }).expect(200)
    if (at) await dated(opened.id, at)
    return opened
  }

  describe('finding', () => {
    it('AC-1 · lists the open tickets of every account, the one that has waited longest first', async () => {
      // Arrange
      const recent = await ticket(new Date('1990-01-02T12:00:00Z'))
      const oldest = await ticket(new Date('1990-01-01T12:00:00Z'), 'Senha não chega')
      const done = await answered(new Date('1990-01-01T06:00:00Z'))

      // Act
      const response = await admin.tickets({ status: 'open', size: '100' })

      // Assert
      expect(response.status).toBe(200)
      expect(mine(response.body, [recent.id, oldest.id, done.id])).toEqual([oldest.id, recent.id])
      expect(response.body.tickets[0]).toEqual({
        id: oldest.id,
        code: expect.stringMatching(/^CH-\d{4,}$/),
        subject: 'Senha não chega',
        status: 'open',
        openedBy: { name: 'Ana Souza', email: oldest.owner.email },
        openedAt: '1990-01-01T12:00:00.000Z',
        lastMessageAt: '1990-01-01T12:00:00.000Z',
        lastActivityAt: '1990-01-01T12:00:00.000Z',
        closedAt: null,
        closedBy: null,
        accountName: 'Ana Souza',
      })
    })

    it.each([
      ['answered', answered],
      ['closed', closed],
    ])('AC-2 · lists the %s tickets, the most recent last message first', async (status, make) => {
      // Arrange
      const older = await make(new Date('2990-01-01T12:00:00Z'))
      const newer = await make(new Date('2990-01-02T12:00:00Z'))
      const open = await ticket()

      // Act
      const response = await admin.tickets({ status, size: '100' })

      // Assert
      expect(response.status).toBe(200)
      expect(mine(response.body, [older.id, newer.id, open.id])).toEqual([newer.id, older.id])
      expect(response.body.tickets.every((item: PlatformTicketSummary) => item.status === status)).toBe(true)
    })

    it('SPEC-024 AC-29 · refuses a status that does not exist', async () => {
      // Act
      const response = await admin.tickets({ status: 'pending' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { status: SUPPORT_MESSAGES.status } })
    })

    it('AC-3 · answers one page at a time, with the total', async () => {
      // Arrange
      await ticket()
      await ticket()

      // Act
      const response = await admin.tickets({ page: '2', size: '1' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ page: 2, size: 1 })
      expect(response.body.tickets).toHaveLength(1)
      expect(response.body.total).toBeGreaterThanOrEqual(2)
    })

    it('AC-3 · a page past the end comes empty, with the total', async () => {
      // Arrange
      await ticket()

      // Act
      const response = await admin.tickets({ page: '1000000', size: '1' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.tickets).toEqual([])
      expect(response.body.total).toBeGreaterThanOrEqual(1)
    })
  })

  describe('answering', () => {
    it('AC-5 · a ticket comes with every message, the oldest first', async () => {
      // Arrange
      const { owner, id } = await answered()

      // Act
      const response = await admin.ticket(id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        id,
        code: expect.stringMatching(/^CH-\d{4,}$/),
        subject: 'Agenda não abre',
        status: 'answered',
        openedBy: { name: 'Ana Souza', email: owner.email },
        openedAt: expect.any(String),
        lastMessageAt: response.body.messages[1].sentAt,
        lastActivityAt: response.body.messages[1].sentAt,
        closedAt: null,
        closedBy: null,
        accountName: 'Ana Souza',
        linkedTo: null,
        continuedIn: [],
        messages: [
          { id: expect.any(String), author: 'user', text: QUESTION, sentAt: response.body.openedAt },
          { id: expect.any(String), author: 'platform', text: ANSWER, sentAt: expect.any(String) },
        ],
      })
    })

    it('AC-6 · stores the answer as the platform\'s and the ticket becomes answered', async () => {
      // Arrange
      const { owner, id } = await ticket()

      // Act
      const response = await answer(id, ANSWER)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ id, status: 'answered', openedBy: { name: 'Ana Souza', email: owner.email } })
      expect(response.body.messages.map(({ author, text }: { author: string; text: string }) => [author, text])).toEqual([
        ['user', QUESTION],
        ['platform', ANSWER],
      ])
      expect(response.body.lastMessageAt).toBe(response.body.messages[1].sentAt)
      expect(await stored(id)).toMatchObject({ status: 'answered', messages: [{ author: 'user' }, { author: 'platform', text: ANSWER }] })
    })

    it('AC-6 · the psychologist reads the answer and can reply', async () => {
      // Arrange
      const { owner, id } = await answered()

      // Act
      const response = await owner.replyToTicket(id, { message: 'Agora abriu.' })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body.messages.map(({ text }: { text: string }) => text)).toEqual([QUESTION, ANSWER, 'Agora abriu.'])
    })

    it.each([
      ['empty', ' \n ', SUPPORT_MESSAGES.message],
      ['over the limit', 'a'.repeat(5001), SUPPORT_MESSAGES.messageLimit],
    ])('AC-7 · refuses an answer %s and stores nothing', async (_, message, error) => {
      // Arrange
      const { id } = await ticket()

      // Act
      const response = await answer(id, message)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { message: error } })
      expect(await stored(id)).toMatchObject({ status: 'open', messages: [{ author: 'user' }] })
    })

    it.each([
      ['answered', answered],
      ['closed', closed],
    ])('AC-8 · refuses to answer a ticket %s and stores nothing', async (status, make) => {
      // Arrange
      const { id } = await make()

      // Act
      const response = await answer(id, 'Outra resposta.')

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: SUPPORT_MESSAGES.noReplyNow })
      expect(await stored(id)).toMatchObject({ status, messages: [{ author: 'user' }, { author: 'platform', text: ANSWER }] })
    })

    it('AC-8 · of two answers sent at the same time, only one is stored', async () => {
      // Arrange
      const { id } = await ticket()

      // Act
      const responses = await Promise.all([answer(id, 'Primeira.'), answer(id, 'Segunda.')])

      // Assert
      expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([201, 409])
      expect((await stored(id)).messages).toHaveLength(2)
    })
  })

  describe('closing', () => {
    it.each([
      ['open', ticket],
      ['answered', answered],
    ])('AC-9 · closes a ticket %s', async (_, make) => {
      // Arrange
      const { id } = await make()

      // Act
      const response = await admin.close(id, { lastMessageId: await lastMessageId(id) })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id, status: 'closed' })
      expect((await stored(id)).status).toBe('closed')
    })

    it('AC-9 · after it, the psychologist reads it and cannot reply', async () => {
      // Arrange
      const { owner, id } = await closed()

      // Act
      const response = await owner.replyToTicket(id, { message: 'Ainda preciso de ajuda.' })

      // Assert
      expect(response.status).toBe(409)
      expect((await owner.ticket(id)).body).toMatchObject({ status: 'closed' })
      expect((await stored(id)).messages).toHaveLength(2)
    })

    it('AC-10 · a message that arrived after the one seen keeps the ticket as it was', async () => {
      // Arrange
      const { owner, id } = await answered()
      const seen = await lastMessageId(id)
      await owner.replyToTicket(id, { message: 'Agora abriu, mas some.' }).expect(201)

      // Act
      const response = await admin.close(id, { lastMessageId: seen })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: SUPPORT_MESSAGES.newMessage })
      expect(await stored(id)).toMatchObject({ status: 'open' })
    })

    it('AC-10 · a ticket already closed is answered as it is', async () => {
      // Arrange
      const { id } = await closed()

      // Act
      const response = await admin.close(id, { lastMessageId: randomUUID() })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id, status: 'closed' })
    })
  })

  describe('errors and access', () => {
    const routes = [
      ['GET /:id', (id: string) => admin.ticket(id)],
      ['POST /:id/answers', (id: string) => admin.answer(id, { message: ANSWER, lastMessageId: randomUUID() })],
      ['POST /:id/close', (id: string) => admin.close(id, { lastMessageId: randomUUID() })],
    ] as const

    it.each(routes.flatMap(([route, call]) => [randomUUID(), 'abc'].map((id) => [route, id, call] as const)))(
      'AC-13 · %s answers 404 to the id %s',
      async (_, id, call) => {
        // Act
        const response = await call(id)

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: SUPPORT_MESSAGES.notFound })
      },
    )

    it.each([
      ['GET /', 'get', ''],
      ['GET /:id', 'get', '/:id'],
      ['POST /:id/answers', 'post', '/:id/answers'],
      ['POST /:id/close', 'post', '/:id/close'],
    ] as const)('AC-14 · %s refuses a psychologist, even for her own ticket, and does nothing', async (_, method, path) => {
      // Arrange
      const { owner, id } = await ticket()
      const body = { message: ANSWER, lastMessageId: await lastMessageId(id) }

      // Act
      const response = await owner.as(method, `/api/platform-admin/tickets${path.replace(':id', id)}`).send(body)

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual(NO_ACCESS)
      expect(await stored(id)).toMatchObject({ status: 'open', messages: [{ author: 'user' }] })
    })

    it.each([
      ['get', ''],
      ['get', '/:id'],
      ['post', '/:id/answers'],
      ['post', '/:id/close'],
    ] as const)('AC-14 · %s %s answers 401 without a valid token', async (method, path) => {
      // Arrange
      const { id } = await ticket()

      // Act
      const response = await request(t.app.getHttpServer())
        [method](`/api/platform-admin/tickets${path.replace(':id', id)}`)
        .set('Authorization', 'Bearer abc')
        .send({ message: ANSWER, lastMessageId: await lastMessageId(id) })

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it.each([
      ['GET /', () => admin.tickets({ size: '1' })],
      ['GET /:id', (id: string) => admin.ticket(id)],
      ['POST /:id/answers', (id: string) => answer(id, ANSWER)],
    ])('AC-15 · %s is not cached', async (_, call) => {
      // Arrange
      const { id } = await ticket()

      // Act
      const response = await call(id)

      // Assert
      expect(response.status).toBeLessThan(300)
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-15 · closing is not cached', async () => {
      // Arrange
      const { id } = await ticket()

      // Act
      const response = await admin.close(id, { lastMessageId: await lastMessageId(id) })

      // Assert
      expect(response.status).toBe(200)
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-15 · a refusal carries no text of the ticket nor who opened it', async () => {
      // Arrange
      const { owner, id } = await answered()
      const before = t.logger.lines.length

      // Act
      const response = await answer(id, 'Relato sigiloso')

      // Assert
      expect(response.status).toBe(409)
      const said = t.logger.lines.slice(before).join('\n') + response.text
      for (const personal of ['Relato sigiloso', 'Agenda não abre', 'Ana Souza', owner.email]) expect(said).not.toContain(personal)
    })

    it('AC-15 · an unexpected failure logs no text of the ticket nor who opened it', async () => {
      // Arrange
      const { owner, id } = await ticket()
      const before = t.logger.lines.length
      jest.spyOn(t.prisma, '$transaction').mockRejectedValue(new Error(`Failed with "Relato sigiloso" of ${owner.email}`))

      // Act
      const response = await answer(id, 'Relato sigiloso')

      // Assert
      expect(response.status).toBe(500)
      const said = t.logger.lines.slice(before).join('\n') + response.text
      for (const personal of ['Relato sigiloso', 'Agenda não abre', 'Ana Souza', owner.email]) expect(said).not.toContain(personal)
    })
  })
})
