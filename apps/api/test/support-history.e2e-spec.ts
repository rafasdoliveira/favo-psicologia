import { AUTH_MESSAGES, PLATFORM_TICKET_MESSAGES, SESSION_MESSAGES, SUPPORT_MESSAGES } from '@favo/shared'
import type { SupportTicket, SupportTicketSummary } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import { type PlatformAdmin, platformAdmin } from './support/platform-admin'
import { type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const SETUP_TIMEOUT = 30_000
const invalid = (field: string, message: string) => ({ message: AUTH_MESSAGES.invalidData, fields: { [field]: message } })

// SPEC-024 · Follow support tickets as a history (needs the database from docker-compose.yml)
describe('support tickets as a history', () => {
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

  const signedIn = () => signedInPsychologist(t, created)
  const lastOf = (ticket: SupportTicket) => ticket.messages.at(-1)!.id

  async function opened(owner: Psychologist, changes: object = {}): Promise<SupportTicket> {
    return (await owner.openTicket({ id: randomUUID(), subject: 'Erro ao imprimir', message: 'Não imprime.', ...changes }).expect(201)).body
  }

  async function answered(owner: Psychologist): Promise<SupportTicket> {
    const ticket = await opened(owner)
    return (await admin.answer(ticket.id, { message: 'Já corrigimos.', lastMessageId: lastOf(ticket) }).expect(201)).body
  }

  async function closed(owner: Psychologist, changes: object = {}): Promise<SupportTicket> {
    const ticket = await opened(owner, changes)
    return (await owner.closeTicket(ticket.id, lastOf(ticket)).expect(200)).body
  }

  function stored(id: string) {
    return t.prisma.supportTicket.findUniqueOrThrow({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } })
  }

  /** Runs `act` while another request holds the ticket, with a message of its own stored before it lets go. */
  async function whileAMessageArrives<T>(id: string, act: () => PromiseLike<T>) {
    let acting: Promise<T> | undefined
    await t.prisma.$transaction(async (tx) => {
      const at = new Date()
      await tx.supportTicket.update({ where: { id }, data: { status: 'open', lastMessageAt: at, lastActivityAt: at } })
      await tx.supportMessage.create({ data: { ticketId: id, author: 'user', text: 'Mais uma coisa.', createdAt: at } })
      acting = Promise.resolve(act())
      await new Promise((resolve) => setTimeout(resolve, 500))
    })
    return acting!
  }

  describe('finding', () => {
    it.each([
      ['a part of the subject, without accents or case', () => ' IMPRESSAO ', ['a']],
      ['the whole code, in any case', (a: SupportTicket) => a.code.toLowerCase(), ['a']],
      ['the number', (a: SupportTicket) => a.code.slice(3), ['a', 'b']],
      ['a sign that the database treats as any text', () => '%', ['c']],
    ])('AC-2 · finds by %s', async (_, searchFor, expected) => {
      // Arrange
      const owner = await signedIn()
      const a = await opened(owner, { subject: 'Impressão da anamnese' })
      const b = await opened(owner, { subject: `Continua o ${a.code.slice(3)}` })
      const c = await opened(owner, { subject: 'Zoom em 100%' })
      const names = new Map([[a.id, 'a'], [b.id, 'b'], [c.id, 'c']])

      // Act
      const response = await owner.tickets({ search: searchFor(a) })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.total).toBe(expected.length)
      expect(response.body.tickets.map(({ id }: SupportTicketSummary) => names.get(id)).sort()).toEqual(expected)
    })

    it('AC-3 · lists only the ones with the status asked for', async () => {
      // Arrange
      const owner = await signedIn()
      await opened(owner)
      const done = await closed(owner)

      // Act
      const response = await owner.tickets({ status: 'closed' })

      // Assert
      expect(response.body).toMatchObject({ total: 1, tickets: [{ id: done.id, status: 'closed' }] })
    })

    it('AC-1 · closing is an activity: the ticket goes to the top', async () => {
      // Arrange
      const owner = await signedIn()
      const older = await opened(owner)
      await opened(owner)
      const { body } = await owner.closeTicket(older.id, lastOf(older)).expect(200)

      // Act
      const response = await owner.tickets()

      // Assert
      expect(response.body.tickets[0]).toMatchObject({ id: older.id, lastActivityAt: body.closedAt, closedBy: 'user' })
    })

    it.each([
      ['a search too long', { search: 'a'.repeat(201) }, invalid('search', 'Informe uma busca de até 200 caracteres.')],
      ['an unknown status', { status: 'pending' }, invalid('status', 'Escolha entre abertos, respondidos e fechados.')],
    ])('AC-29 · refuses %s, on both sides', async (_, query, expected) => {
      // Arrange
      const owner = await signedIn()

      // Act
      const responses = await Promise.all([owner.tickets(query), admin.tickets(query)])

      // Assert
      expect(responses.map(({ status, body }) => [status, body])).toEqual([[400, expected], [400, expected]])
    })

    it('AC-27 · the search never finds a ticket of someone else', async () => {
      // Arrange
      const theirs = await opened(await signedIn())
      const owner = await signedIn()

      // Act
      const response = await owner.tickets({ search: theirs.code })

      // Assert
      expect(response.body).toMatchObject({ total: 0, tickets: [] })
    })
  })

  describe('writing', () => {
    it('AC-12 · adds a message to an open ticket, which keeps its place among the ones that wait', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await opened(owner)
      const { waitingSince } = await stored(ticket.id)

      // Act
      const response = await owner.replyToTicket(ticket.id, { message: 'Só no celular.' })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ status: 'open', messages: [{ text: 'Não imprime.' }, { author: 'user', text: 'Só no celular.' }] })
      expect(await stored(ticket.id)).toMatchObject({ waitingSince })
    })

    it('AC-11 · a reply to an answered ticket starts to wait when it is sent', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await answered(owner)

      // Act
      const response = await owner.replyToTicket(ticket.id, { message: 'Continua.' })

      // Assert
      expect(response.body.status).toBe('open')
      expect((await stored(ticket.id)).waitingSince.toISOString()).toBe(response.body.lastMessageAt)
    })

    it('AC-13 · the same message sent again by an address in capitals is the same', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await opened(owner)
      const sent = { id: randomUUID(), message: 'Só no celular.' }
      await owner.replyToTicket(ticket.id, sent).expect(201)

      // Act
      const response = await owner.replyToTicket(ticket.id.toUpperCase(), sent)

      // Assert
      expect(response.status).toBe(200)
      expect((await stored(ticket.id)).messages).toHaveLength(2)
    })

    it('AC-13 · the same message sent again is stored once, even after the ticket is closed', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await opened(owner)
      const sent = { id: randomUUID(), message: 'Só no celular.' }
      const { body } = await owner.replyToTicket(ticket.id, sent).expect(201)
      await owner.closeTicket(ticket.id, lastOf(body)).expect(200)

      // Act
      const response = await owner.replyToTicket(ticket.id, sent)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ status: 'closed', messages: [{}, { id: sent.id, text: sent.message }] })
    })

    it('AC-13 · the same message sent at once is stored once', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await opened(owner)
      const sent = { id: randomUUID(), message: 'Só no celular.' }

      // Act
      const responses = await Promise.all([1, 2, 3].map(() => owner.replyToTicket(ticket.id, sent)))

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([200, 200, 201])
      expect((await stored(ticket.id)).messages).toHaveLength(2)
    })

    it.each([
      ['with another text', (ticket: SupportTicket) => ticket.id, 'Outro texto.'],
      ['in another ticket', (_: SupportTicket, other: SupportTicket) => other.id, 'Só no celular.'],
    ])('AC-13 · refuses the id of a message %s', async (_, ticketOf, message) => {
      // Arrange
      const owner = await signedIn()
      const [ticket, other] = [await opened(owner), await opened(owner)]
      const id = randomUUID()
      await owner.replyToTicket(ticket.id, { id, message: 'Só no celular.' }).expect(201)

      // Act
      const response = await owner.replyToTicket(ticketOf(ticket, other), { id, message })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: 'Esta mensagem já foi enviada. Copie o que digitou e recarregue a página.' })
      expect((await stored(other.id)).messages).toHaveLength(1)
    })

    it.each(['x', null])('AC-29 · refuses a message with the id %s', async (id) => {
      // Arrange
      const owner = await signedIn()
      const ticket = await opened(owner)

      // Act
      const response = await owner.replyToTicket(ticket.id, { id, message: 'Só no celular.' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual(invalid('id', 'Recarregue a página e tente de novo.'))
    })
  })

  describe('closing', () => {
    it.each([
      ['open', opened],
      ['answered', answered],
    ])('AC-14 · closes her ticket %s, for both sides', async (_, make) => {
      // Arrange
      const owner = await signedIn()
      const ticket = await make(owner)

      // Act
      const response = await owner.closeTicket(ticket.id, lastOf(ticket))

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ status: 'closed', closedBy: 'user', closedAt: expect.any(String), lastActivityAt: response.body.closedAt })
      expect((await admin.ticket(ticket.id)).body).toMatchObject({ status: 'closed', closedBy: 'user' })
    })

    it('AC-15 · an answer she did not see keeps the ticket as it was', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await opened(owner)
      await admin.answer(ticket.id, { message: 'Já corrigimos.', lastMessageId: lastOf(ticket) }).expect(201)

      // Act
      const response = await owner.closeTicket(ticket.id, lastOf(ticket))

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: 'Chegou uma mensagem nova neste chamado. Recarregue a página antes de fechar.' })
      expect(await stored(ticket.id)).toMatchObject({ status: 'answered', closedAt: null })
    })

    it('AC-15 · a message that arrives while it is closed keeps it open', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await answered(owner)

      // Act
      const response = await whileAMessageArrives(ticket.id, () => owner.closeTicket(ticket.id, lastOf(ticket)))

      // Assert
      expect(response.status).toBe(409)
      expect(await stored(ticket.id)).toMatchObject({ status: 'open', closedAt: null })
    })

    it('AC-15 · one already closed is answered as it is', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await closed(owner)

      // Act
      const response = await owner.closeTicket(ticket.id, randomUUID())

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual(ticket)
    })

    it('AC-24 · the platform closes it as the platform', async () => {
      // Arrange
      const ticket = await opened(await signedIn())

      // Act
      const response = await admin.close(ticket.id, { lastMessageId: lastOf(ticket) })

      // Assert
      expect(response.body).toMatchObject({ status: 'closed', closedBy: 'platform', closedAt: expect.any(String) })
    })
  })

  describe('linking', () => {
    it('AC-20 · stores the link, which both tickets show', async () => {
      // Arrange
      const owner = await signedIn()
      const old = await closed(owner)

      // Act
      const response = await owner.openTicket({ id: randomUUID(), subject: 'De novo', message: 'Voltou.', linkedCode: old.code.toLowerCase() })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body.linkedTo).toEqual({ id: old.id, code: old.code, subject: old.subject })
      expect((await owner.ticket(old.id)).body.continuedIn).toEqual([{ id: response.body.id, code: response.body.code, subject: 'De novo' }])
    })

    it('AC-20 · sent again with the same code it is the same ticket, and with another it is refused', async () => {
      // Arrange
      const owner = await signedIn()
      const [old, other] = [await closed(owner), await closed(owner)]
      const sent = { id: randomUUID(), subject: 'De novo', message: 'Voltou.', linkedCode: old.code }
      await owner.openTicket(sent).expect(201)

      // Act
      const responses = await Promise.all([sent, { ...sent, linkedCode: other.code }, { ...sent, linkedCode: null }].map((body) => owner.openTicket(body)))

      // Assert
      expect(responses.map(({ status }) => status)).toEqual([200, 409, 409])
      expect(responses[1].body).toEqual({ message: SUPPORT_MESSAGES.alreadySent })
    })

    it.each([
      ['of a ticket not closed', async (owner: Psychologist) => (await opened(owner)).code],
      ['of someone else', async () => (await closed(await signedIn())).code],
      ['that does not exist', () => Promise.resolve('CH-999999999')],
      ['that is not one', () => Promise.resolve('impressora')],
    ])('AC-19 · refuses a code %s, with the same answer, and stores nothing', async (_, codeFor) => {
      // Arrange
      const owner = await signedIn()
      const linkedCode = await codeFor(owner)
      const id = randomUUID()

      // Act
      const response = await owner.openTicket({ id, subject: 'De novo', message: 'Voltou.', linkedCode })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual(invalid('linkedCode', 'Nenhum chamado seu, já fechado, tem este código. Confira.'))
      expect(await t.prisma.supportTicket.count({ where: { id } })).toBe(0)
    })

    it('AC-26 · tickets opened at once get different codes, and one sent is ignored', async () => {
      // Arrange
      const owner = await signedIn()

      // Act
      const tickets = await Promise.all([1, 2, 3].map(() => opened(owner, { code: 'CH-1', number: 1 })))

      // Assert
      const numbers = tickets.map(({ code }) => Number(code.slice(3)))
      expect(new Set(numbers).size).toBe(3)
      expect(Math.min(...numbers)).toBeGreaterThan(1000)
    })
  })

  describe('platform admin', () => {
    it('AC-21 · finds by the name of the account, and lists every status by default', async () => {
      // Arrange
      const owner = await signedIn()
      const name = `Consultório ${randomUUID()}`
      await t.prisma.account.update({ where: { id: owner.accountId }, data: { name, searchKey: name.toLowerCase().replace('ó', 'o') } })
      const [open, done] = [await opened(owner), await closed(owner)]

      // Act
      const response = await admin.tickets({ search: name.toUpperCase() })

      // Assert
      expect(response.body.total).toBe(2)
      expect(response.body.tickets).toMatchObject([
        { id: done.id, accountName: name },
        { id: open.id, accountName: name },
      ])
    })

    it('AC-21 · among the open ones, who has waited longest comes first, whatever was added later', async () => {
      // Arrange
      const owner = await signedIn()
      const subject = `Fila ${randomUUID()}`
      const [first, second] = [await opened(owner, { subject }), await opened(owner, { subject })]
      await owner.replyToTicket(first.id, { message: 'Só no celular.' }).expect(201)

      // Act
      const response = await admin.tickets({ status: 'open', search: subject })

      // Assert
      expect(response.body.tickets.map(({ id }: SupportTicketSummary) => id)).toEqual([first.id, second.id])
    })

    it('AC-23 · an answer to a message that is no longer the last is refused', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await opened(owner)
      await owner.replyToTicket(ticket.id, { message: 'Só no celular.' }).expect(201)

      // Act
      const refused = await admin.answer(ticket.id, { message: 'Já corrigimos.', lastMessageId: lastOf(ticket) })

      // Assert
      expect(refused.status).toBe(409)
      expect(refused.body).toEqual({ message: 'Chegou uma mensagem nova neste chamado. Leia antes de responder.' })
      expect((await stored(ticket.id)).messages).toHaveLength(2)
    })

    it('AC-23 · an answer to the last message is stored', async () => {
      // Arrange
      const owner = await signedIn()
      const ticket = await opened(owner)
      const { body } = await owner.replyToTicket(ticket.id, { message: 'Só no celular.' }).expect(201)

      // Act
      const response = await admin.answer(ticket.id, { message: 'Já corrigimos.', lastMessageId: lastOf(body) })

      // Assert
      expect(response.status).toBe(201)
      expect((await stored(ticket.id)).messages).toHaveLength(3)
    })

    it('AC-23 · a message that arrives while the answer is sent refuses it', async () => {
      // Arrange
      const ticket = await opened(await signedIn())

      // Act
      const response = await whileAMessageArrives(ticket.id, () => admin.answer(ticket.id, { message: 'Já corrigimos.', lastMessageId: lastOf(ticket) }))

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PLATFORM_TICKET_MESSAGES.newMessage })
      expect(await stored(ticket.id)).toMatchObject({ status: 'open', messages: [{ author: 'user' }, { author: 'user' }] })
    })

    it('AC-29 · an answer needs the last message read', async () => {
      // Arrange
      const ticket = await opened(await signedIn())

      // Act
      const response = await admin.answer(ticket.id, { message: 'Já corrigimos.' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual(invalid('lastMessageId', SUPPORT_MESSAGES.id))
    })

    it('AC-28 · her routes refuse the platform admin, the closing included', async () => {
      // Arrange
      const ticket = await opened(await signedIn())
      const routes = [['get', ''], ['post', ''], ['get', `/${ticket.id}`], ['post', `/${ticket.id}/replies`], ['post', `/${ticket.id}/close`]] as const

      // Act
      const responses = await Promise.all(routes.map(([method, path]) => admin.as(method, `/api/support-tickets${path}`)))

      // Assert
      expect(responses.map(({ status, body }) => [status, body])).toEqual(routes.map(() => [403, { message: SESSION_MESSAGES.noAccess }]))
      expect((await stored(ticket.id)).status).toBe('open')
    })
  })

  it('AC-31 · searching, closing and their refusals leave no text in the log', async () => {
    // Arrange
    const owner = await signedIn()
    const ticket = await closed(owner, { subject: 'Sigiloso', message: 'Relato sigiloso' })
    t.logger.lines.length = 0

    // Act
    const responses = await Promise.all([
      owner.tickets({ search: `sigiloso${'a'.repeat(200)}` }),
      owner.replyToTicket(ticket.id, { message: 'Relato sigiloso' }),
      owner.openTicket({ id: randomUUID(), subject: 'Sigiloso', message: 'Relato sigiloso', linkedCode: 'sigiloso' }),
    ])

    // Assert
    expect(responses.map(({ status }) => status)).toEqual([400, 409, 400])
    expect(t.logger.lines.join('\n') + responses.map(({ text }) => text).join('\n')).not.toMatch(/sigiloso/i)
  })

  it('AC-31 · the answer to a closing is not cached', async () => {
    // Arrange
    const owner = await signedIn()
    const ticket = await opened(owner)

    // Act
    const response = await owner.closeTicket(ticket.id, lastOf(ticket))

    // Assert
    expect(response.headers['cache-control']).toBe('no-store')
  })
})
