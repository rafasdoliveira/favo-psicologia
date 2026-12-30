import { AUTH_MESSAGES, SESSION_MESSAGES, SUPPORT_MESSAGES } from '@favo/shared'
import type { SupportTicketSummary } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { memberToken, type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const MESSAGE = 'A agenda não abre.\n\nDesde ontem.'
const REPLY = 'Continua sem abrir.'

function newTicket(changes: object = {}) {
  return { id: randomUUID(), subject: 'Agenda não abre', message: MESSAGE, ...changes }
}

// SPEC-013 · Open and follow support tickets (needs the database from docker-compose.yml)
describe('support tickets', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  const signedIn = () => signedInPsychologist(t, created)

  async function withTicket(changes: object = {}) {
    const owner = await signedIn()
    const sent = newTicket(changes)
    await owner.openTicket(sent).expect(201)
    return { owner, sent }
  }

  /** What the platform does in US-008. */
  async function answer(id: string, at = new Date()) {
    await t.prisma.supportTicket.update({
      where: { id },
      data: { status: 'answered', lastMessageAt: at, lastActivityAt: at, messages: { create: { author: 'platform', text: 'Já corrigimos.', createdAt: at } } },
    })
  }

  function close(id: string) {
    return t.prisma.supportTicket.update({ where: { id }, data: { status: 'closed' } })
  }

  function stored(id: string) {
    return t.prisma.supportTicket.findUniqueOrThrow({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } })
  }

  describe('opening', () => {
    it('AC-1 · stores the ticket as open, with the message', async () => {
      // Arrange
      const owner = await signedIn()
      const sent = newTicket()

      // Act
      const response = await owner.openTicket(sent)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({
        id: sent.id,
        code: expect.stringMatching(/^CH-\d{4,}$/),
        subject: 'Agenda não abre',
        status: 'open',
        openedAt: expect.any(String),
        lastMessageAt: response.body.openedAt,
        lastActivityAt: response.body.openedAt,
        closedAt: null,
        closedBy: null,
        linkedTo: null,
        continuedIn: [],
        messages: [{ id: expect.any(String), author: 'user', text: MESSAGE, sentAt: response.body.openedAt }],
      })
      expect(await stored(sent.id)).toMatchObject({ accountId: owner.accountId, userId: owner.userId, status: 'open' })
    })

    it('AC-3 · refuses fields against their rules and stores nothing', async () => {
      // Arrange
      const owner = await signedIn()

      // Act
      const response = await owner.openTicket(newTicket({ subject: ' ', message: 'a'.repeat(5001) }))

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        message: AUTH_MESSAGES.invalidData,
        fields: { subject: SUPPORT_MESSAGES.subject, message: SUPPORT_MESSAGES.messageLimit },
      })
      expect(await t.prisma.supportTicket.count({ where: { userId: owner.userId } })).toBe(0)
    })

    it('AC-4 · the same ticket sent again answers the one stored', async () => {
      // Arrange
      const { owner, sent } = await withTicket()

      // Act
      const response = await owner.openTicket(sent)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id: sent.id, subject: sent.subject })
      expect((await stored(sent.id)).messages).toHaveLength(1)
    })

    it('AC-4 · the same ticket sent at once is stored once', async () => {
      // Arrange
      const owner = await signedIn()
      const sent = newTicket()

      // Act
      const responses = await Promise.all([1, 2, 3].map(() => owner.openTicket(sent)))

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([200, 200, 201])
      expect((await stored(sent.id)).messages).toHaveLength(1)
    })

    it.each([
      ['subject', { subject: 'Outro' }],
      ['message', { message: 'Outra' }],
    ])('AC-4 · refuses the same id with another %s', async (_, changes) => {
      // Arrange
      const { owner, sent } = await withTicket()

      // Act
      const response = await owner.openTicket({ ...sent, ...changes })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: 'Este chamado já foi enviado. Copie o que digitou e recarregue a página.' })
      expect(await stored(sent.id)).toMatchObject({ subject: sent.subject, messages: [{ text: MESSAGE }] })
    })

    it('AC-4 · refuses an id used by someone else', async () => {
      // Arrange
      const { owner, sent } = await withTicket()
      const other = await signedIn()

      // Act
      const response = await other.openTicket(sent)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: SUPPORT_MESSAGES.alreadySent })
      expect((await stored(sent.id)).userId).toBe(owner.userId)
    })
  })

  describe('following', () => {
    it('AC-5 · lists the most recent last message first', async () => {
      // Arrange
      const { owner, sent } = await withTicket()
      const newer = newTicket({ subject: 'Dúvida' })
      await owner.openTicket(newer).expect(201)
      await answer(sent.id)

      // Act
      const response = await owner.tickets()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ total: 2, page: 1 })
      const dates = { openedAt: expect.any(String), lastMessageAt: expect.any(String), lastActivityAt: expect.any(String), closedAt: null, closedBy: null }
      const code = expect.stringMatching(/^CH-\d{4,}$/)
      expect(response.body.tickets).toEqual([
        { id: sent.id, code, subject: sent.subject, status: 'answered', ...dates },
        { id: newer.id, code, subject: 'Dúvida', status: 'open', ...dates },
      ])
    })

    it('AC-6 · gives the page asked for and the total', async () => {
      // Arrange
      const { owner, sent } = await withTicket()
      await owner.openTicket(newTicket()).expect(201)

      // Act
      const response = await owner.tickets({ page: '2', size: '1' })

      // Assert
      expect(response.body).toMatchObject({ total: 2, page: 2, size: 1, tickets: [{ id: sent.id }] })
    })

    it('AC-8 · gives every message, the oldest first, with who wrote it', async () => {
      // Arrange
      const { owner, sent } = await withTicket()
      await answer(sent.id)

      // Act
      const response = await owner.ticket(sent.id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({
        status: 'answered',
        messages: [
          { author: 'user', text: MESSAGE },
          { author: 'platform', text: 'Já corrigimos.' },
        ],
      })
    })

    it('AC-9 · a reply to an answered ticket opens it again', async () => {
      // Arrange
      const { owner, sent } = await withTicket()
      await answer(sent.id)

      // Act
      const response = await owner.replyToTicket(sent.id, { message: REPLY })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({
        id: sent.id,
        status: 'open',
        messages: [{ author: 'user' }, { author: 'platform' }, { author: 'user', text: REPLY, sentAt: response.body.lastMessageAt }],
      })
      expect(await stored(sent.id)).toMatchObject({ status: 'open', messages: [{}, {}, { text: REPLY }] })
    })

    it('AC-3 · refuses a blank reply', async () => {
      // Arrange
      const { owner, sent } = await withTicket()
      await answer(sent.id)

      // Act
      const response = await owner.replyToTicket(sent.id, { message: ' ' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { message: SUPPORT_MESSAGES.message } })
      expect(await stored(sent.id)).toMatchObject({ status: 'answered', messages: [{}, {}] })
    })

    it('AC-11, SPEC-024 AC-16 · refuses a reply to a ticket that is closed', async () => {
      // Arrange
      const { owner, sent } = await withTicket()
      await close(sent.id)

      // Act
      const response = await owner.replyToTicket(sent.id, { message: REPLY })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: 'Este chamado não aceita resposta agora. Copie o que digitou e recarregue a página.' })
      const ticket = await stored(sent.id)
      expect(ticket.status).toBe('closed')
      expect(ticket.messages).toHaveLength(1)
    })

    it('SPEC-024 AC-12 · of messages sent at once, each is stored', async () => {
      // Arrange
      const { owner, sent } = await withTicket()
      await answer(sent.id)

      // Act
      const responses = await Promise.all(['A', 'B', 'C'].map((message) => owner.replyToTicket(sent.id, { message })))

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 201, 201])
      expect((await stored(sent.id)).messages).toHaveLength(5)
    })
  })

  describe('access and secrecy', () => {
    type Route = readonly [method: 'get' | 'post', path: string]
    const onTicket: Route[] = [
      ['get', ''],
      ['post', '/replies'],
      ['post', '/close'],
    ]

    function call([method, path]: Route, token?: string) {
      const sent = request(t.app.getHttpServer())[method](`/api/support-tickets${path}`)
      if (token) void sent.set('Authorization', `Bearer ${token}`)
      return method === 'post' ? sent.send(path ? { id: randomUUID(), message: REPLY, lastMessageId: randomUUID() } : newTicket()) : sent
    }

    const people: [string, (owner: Psychologist, other: Psychologist) => string][] = [
      ['another account', (_, other) => memberToken(t, other, other)],
      ['another member of the account', (owner, other) => memberToken(t, owner, other)],
    ]

    it.each(onTicket.flatMap((route) => people.map(([who, token]) => [...route, who, token] as const)))(
      'AC-14 · %s on the ticket%s answers 404 to %s',
      async (method, path, _, token) => {
        // Arrange
        const { owner, sent } = await withTicket()
        await answer(sent.id)
        const other = await signedIn()

        // Act
        const response = await call([method, `/${sent.id}${path}`], token(owner, other))

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: SUPPORT_MESSAGES.notFound })
        expect(await stored(sent.id)).toMatchObject({ status: 'answered', messages: [{}, {}] })
      },
    )

    it.each(onTicket.flatMap((route) => [[...route, randomUUID()] as const, [...route, 'nao-e-um-id'] as const]))(
      'AC-14 · %s on the ticket%s answers 404 for the id %s',
      async (method, path, id) => {
        // Arrange
        const owner = await signedIn()

        // Act
        const response = await call([method, `/${id}${path}`], memberToken(t, owner, owner))

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: SUPPORT_MESSAGES.notFound })
      },
    )

    it.each(people)('AC-15 · the list has nothing of hers for %s', async (_, token) => {
      // Arrange
      const { owner } = await withTicket()
      const other = await signedIn()

      // Act
      const response = await call(['get', ''], token(owner, other))

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ tickets: [] as SupportTicketSummary[], total: 0 })
    })

    it.each<Route>([['get', ''], ['post', ''], ['get', `/${randomUUID()}`], ['post', `/${randomUUID()}/replies`], ['post', `/${randomUUID()}/close`]])(
      'AC-16 · %s %s answers 401 without an access token',
      async (...route) => {
        // Act
        const response = await call(route)

        // Assert
        expect(response.status).toBe(401)
        expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
      },
    )

    it.each([
      ['a ticket', (owner: Psychologist) => owner.openTicket(newTicket({ subject: 'Sigiloso', message: 'Relato sigiloso' })), 201],
      ['an invalid one', (owner: Psychologist) => owner.openTicket({ id: 'x', subject: 'Sigiloso', message: 'Relato sigiloso' }), 400],
      ['a refused reply', async (owner: Psychologist, id: string) => (await close(id), owner.replyToTicket(id, { message: 'Relato sigiloso' })), 409],
    ])('AC-17 · %s leaves no text in the log', async (_, act, status) => {
      // Arrange
      const { owner, sent } = await withTicket()
      t.logger.lines.length = 0

      // Act
      const response = await act(owner, sent.id)

      // Assert
      expect(response.status).toBe(status)
      expect(t.logger.lines.join('\n') + (status === 201 ? '' : response.text)).not.toMatch(/sigiloso/i)
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-17 · an unexpected failure logs no text', async () => {
      // Arrange
      const owner = await signedIn()
      t.logger.lines.length = 0
      jest.spyOn(t.prisma.supportTicket, 'create').mockRejectedValue(new Error('Failed with "Relato sigiloso"'))

      // Act
      const response = await owner.openTicket(newTicket({ message: 'Relato sigiloso' }))

      // Assert
      expect(response.status).toBe(500)
      expect(t.logger.lines).toHaveLength(1)
      expect(t.logger.lines.join('\n') + response.text).not.toContain('Relato sigiloso')
    })

    it.each(['', '/:id'])('AC-17 · reading %s is not cached', async (path) => {
      // Arrange
      const { owner, sent } = await withTicket()

      // Act
      const response = await call(['get', path.replace(':id', sent.id)], memberToken(t, owner, owner))

      // Assert
      expect(response.status).toBe(200)
      expect(response.headers['cache-control']).toBe('no-store')
    })
  })
})
