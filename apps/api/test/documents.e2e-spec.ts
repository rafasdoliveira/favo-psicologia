import { addDays, AUTH_MESSAGES, DOCUMENT_MESSAGES, documentPage, PATIENT_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { PsychologicalDocument } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { careOf } from './support/care'
import { completeContent, delivery, documentsOf } from './support/documents'
import { platformAdmin } from './support/platform-admin'
import { memberToken, scheduledIds, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
const daysAgo = (days: number) => addDays(TODAY, -days)

// SPEC-026 · Write, issue and deliver psychological documents (needs the database from docker-compose.yml)
describe('psychological documents', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  const psychologist = (name?: string) => signedInPsychologist(t, created, name)

  describe('defaults', () => {
    it('AC-2, AC-6 · come from the record, the schedule and the last document issued', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await owner.addPatient('Pedro Reis')
      await documentsOf(owner, other).issued('declaration', { place: 'Santos' })
      await careOf(owner).goals({ demand: 'Medo de dirigir.' }).expect(201)
      await scheduledIds(owner, { date: daysAgo(21), time: '09:00', repeat: { frequency: 'weekly', count: 5 } })

      // Act
      const response = await documentsOf(owner).defaults()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({
        name: 'Maria Oliveira',
        requestedBy: 'Maria Oliveira',
        since: daysAgo(21),
        until: '',
        schedule: expect.stringMatching(/^(às|aos) .+, das 09:00 às 09:50$/),
        place: 'Santos',
        // Today's may not have started yet
        meetings: expect.stringMatching(/^[34]$/),
        duration: '50 minutos',
        demand: 'Medo de dirigir.',
      })
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-3 · bring the end of a closed care', async () => {
      // Arrange
      const owner = await psychologist()
      await careOf(owner).close({ date: daysAgo(1) }).expect(201)

      // Act
      const response = await documentsOf(owner).defaults()

      // Assert
      expect(response.body.until).toBe(daysAgo(1))
    })

    it('AC-2 · a child is represented by the guardian, and what is not known comes empty', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await documentsOf(owner, await owner.addChild()).defaults()

      // Assert
      expect(response.body).toEqual({
        name: 'Lucas Lima',
        requestedBy: 'Paula Lima',
        since: '',
        until: '',
        schedule: '',
        place: '',
        meetings: '',
        duration: '',
        demand: '',
      })
    })
  })

  describe('drafts', () => {
    it('AC-7 · an incomplete one is accepted, and read as it was left', async () => {
      // Arrange
      const owner = await psychologist()
      const documents = documentsOf(owner)

      // Act
      const response = await documents.create('report', { demand: 'Só o começo', unknown: 'x' })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ type: 'report', status: 'draft', revision: 1, issuedOn: null, page: null, delivery: null })
      expect(response.body.content).toMatchObject({ demand: 'Só o começo', analysis: '' })
      expect(response.body.content).not.toHaveProperty('unknown')
      expect((await documents.get(response.body.id)).body).toEqual(response.body)
    })

    it('AC-5, AC-7 · saves over the revision it was read in', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const { id } = (await documents.create('report').expect(201)).body as PsychologicalDocument

      // Act
      const response = await documents.save(id, 1, { demand: 'Outra' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ revision: 2, content: { demand: 'Outra' } })
    })

    it('AC-7 · refuses a text too long, and a kind that does not exist', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const { id } = (await documents.create('report').expect(201)).body as PsychologicalDocument
      const demand = 'a'.repeat(20_001)

      // Act
      const responses = [await documents.create('report', { demand }), await documents.save(id, 1, { demand }), await documents.create('record' as never)]

      // Assert
      expect(responses.map(({ status, body }) => [status, body.fields])).toEqual([
        [400, { demand: DOCUMENT_MESSAGES.textLimit }],
        [400, { demand: DOCUMENT_MESSAGES.textLimit }],
        [400, { type: DOCUMENT_MESSAGES.type }],
      ])
    })

    it('AC-8 · refuses to save or issue over what another tab saved', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const { id } = (await documents.create('declaration', completeContent('declaration')).expect(201)).body as PsychologicalDocument
      await documents.save(id, 1, { purpose: 'Da outra aba' }).expect(200)

      // Act
      const responses = [await documents.save(id, 1, { purpose: 'Desta aba' }), await documents.issue(id, 1)]

      // Assert
      expect(responses.map(({ status, body }) => [status, body])).toEqual(Array(2).fill([409, { message: DOCUMENT_MESSAGES.outdated }]))
      expect((await documents.get(id)).body).toMatchObject({ revision: 2, status: 'draft', content: { purpose: 'Da outra aba' } })
    })

    it('AC-13 · the same one sent twice is stored once, created or saved', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const id = randomUUID()
      await documents.create('report', { demand: 'Um' }, id).expect(201)

      // Act
      const again = await documents.create('report', { demand: 'Um' }, id)
      await documents.save(id, 1, { demand: 'Dois' }).expect(200)
      const savedAgain = await documents.save(id, 1, { demand: 'Dois' })

      // Assert
      expect([again.status, savedAgain.status, savedAgain.body.revision]).toEqual([200, 200, 2])
      expect((await documents.list()).body.documents).toHaveLength(1)
    })

    it('AC-13 · refuses another one with the id of a stored one', async () => {
      // Arrange
      const [owner, stranger] = [await psychologist(), await psychologist()]
      const id = randomUUID()
      await documentsOf(stranger).create('report', { demand: 'Um' }, id).expect(201)

      // Act
      const response = await documentsOf(owner).create('report', { demand: 'Um' }, id)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: DOCUMENT_MESSAGES.outdated })
    })
  })

  describe('issuing', () => {
    it('AC-9, AC-12 · stores the whole text, with who signs it', async () => {
      // Arrange
      const owner = await psychologist()
      const documents = documentsOf(owner)
      const content = completeContent('report')
      const { id } = (await documents.create('report', content).expect(201)).body as PsychologicalDocument
      const signer = await t.prisma.user.findUniqueOrThrow({ where: { id: owner.userId }, select: { name: true, crp: true } })

      // Act
      const response = await documents.issue(id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ status: 'issued', issuedOn: TODAY })
      expect(response.body.page).toEqual(documentPage('report', content, { signer: { name: signer.name, crp: signer.crp! }, date: TODAY }))
    })

    it('AC-12 · nothing that changes afterwards touches it', async () => {
      // Arrange
      const owner = await psychologist()
      const documents = documentsOf(owner)
      const before = await documents.issued('declaration')
      await owner.as('put', '/api/account').send({ name: 'Outro Nome', accountName: 'Outra Conta' }).expect(200)
      await owner.as('put', `/api/patients/${owner.patientId}`).send({ name: 'Nome Novo', birthDate: '1990-01-01', phone: '11912345678' }).expect(200)
      await careOf(owner).close().expect(201)

      // Act
      const response = await documents.get(before.id)

      // Assert
      expect(response.body).toEqual(before)
    })

    it('AC-10 · says what is missing and issues nothing', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const content = completeContent('assessment', { references: '', demand: '' })
      const { id } = (await documents.create('assessment', content).expect(201)).body as PsychologicalDocument

      // Act
      const response = await documents.issue(id)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        message: AUTH_MESSAGES.invalidData,
        fields: { demand: 'Escreva esta parte.', references: 'Sem referências, o documento não pode ser emitido.' },
      })
      expect((await documents.get(id)).body.status).toBe('draft')
    })

    it('AC-11 · one issued is neither saved nor issued again, nor changed or deleted by any other route', async () => {
      // Arrange
      const owner = await psychologist()
      const documents = documentsOf(owner)
      const before = await documents.issued('declaration')

      // Act
      const refused = [await documents.save(before.id, 1, { purpose: 'Outra' }), await documents.issue(before.id)]
      const absent = [await owner.as('patch', `${documents.url}/${before.id}`).send({}), await owner.as('delete', `${documents.url}/${before.id}`)]

      // Assert
      expect(refused.map(({ status, body }) => [status, body])).toEqual(Array(2).fill([409, { message: DOCUMENT_MESSAGES.issued }]))
      expect(absent.map(({ status }) => status)).toEqual([404, 404])
      expect((await documents.get(before.id)).body).toEqual(before)
    })

    it('AC-13 · of two issues at the same time only one is done', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const { id } = (await documents.create('declaration', completeContent('declaration')).expect(201)).body as PsychologicalDocument

      // Act
      const responses = await Promise.all([documents.issue(id), documents.issue(id)])

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([200, 409])
    })
  })

  describe('delivery', () => {
    it('AC-15, AC-18 · is stored, and the list says how each one stands, without the text', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const issued = await documents.issued('declaration', { purpose: 'Comprovação' })
      const draft = (await documents.create('report', { requestedBy: 'Escola', demand: 'Texto do relatório' }).expect(201)).body as PsychologicalDocument

      // Act
      const response = await documents.deliver(issued.id, { interview: false })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({
        ...issued,
        status: 'delivered',
        delivery: { ...delivery({ interview: false }), savedAt: expect.any(String) },
      })
      const list = await documents.list()
      const dates = { startedOn: TODAY, issuedOn: null, deliveredOn: null }
      expect(list.body.documents).toEqual([
        { ...dates, id: draft.id, type: 'report', status: 'draft', purpose: '', requestedBy: 'Escola' },
        { ...dates, id: issued.id, type: 'declaration', status: 'delivered', purpose: 'Comprovação', requestedBy: '', issuedOn: TODAY, deliveredOn: TODAY },
      ])
    })

    it('AC-16 · a report without the interview needs the reason', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const { id } = await documents.issued('report')

      // Act
      const refused = await documents.deliver(id, { interview: false })

      // Assert
      expect(refused.status).toBe(400)
      expect(refused.body.fields).toEqual({ interviewReason: DOCUMENT_MESSAGES.interviewReason })
      const accepted = await documents.deliver(id, { interview: false, interviewReason: 'Mudou de cidade.' })
      expect(accepted.body.delivery).toMatchObject({ interview: false, interviewReason: 'Mudou de cidade.' })
    })

    it('AC-17 · refuses the one of a draft and a second one', async () => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const draft = (await documents.create('report').expect(201)).body as PsychologicalDocument
      const issued = await documents.issued('declaration')
      await documents.deliver(issued.id).expect(201)

      // Act
      const responses = [await documents.deliver(draft.id), await documents.deliver(issued.id, { name: 'Outra pessoa' })]

      // Assert
      expect(responses.map(({ status, body }) => [status, body])).toEqual([
        [409, { message: DOCUMENT_MESSAGES.notIssued }],
        [409, { message: DOCUMENT_MESSAGES.alreadyDelivered }],
      ])
    })

    it.each([
      ['before the issue', { date: daysAgo(1) }, { date: DOCUMENT_MESSAGES.deliveryDate }],
      ['to come', { date: daysAgo(-1) }, { date: DOCUMENT_MESSAGES.deliveryDate }],
      ['without who received it', { name: '' }, { name: DOCUMENT_MESSAGES.recipientName }],
      ['to someone not in the list', { to: 'nobody' }, { to: DOCUMENT_MESSAGES.recipient }],
    ])('AC-17 · refuses one %s', async (_, changes, fields) => {
      // Arrange
      const documents = documentsOf(await psychologist())
      const { id } = await documents.issued('declaration')

      // Act
      const response = await documents.deliver(id, changes)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual(fields)
      expect((await documents.get(id)).body.delivery).toBeNull()
    })
  })

  describe('access', () => {
    const ROUTES = [
      ['get', '', {}],
      ['get', '/defaults', {}],
      ['post', '', { id: randomUUID(), type: 'report', content: {} }],
      ['get', '/:document', {}],
      ['put', '/:document', { revision: 1, content: {} }],
      ['post', '/:document/issue', { revision: 1 }],
      ['post', '/:document/delivery', delivery()],
    ] as const

    async function withDraft() {
      const owner = await psychologist('Nome Sigiloso')
      const { id } = (await documentsOf(owner).create('report', { demand: 'Conteúdo sigiloso' }).expect(201)).body as PsychologicalDocument
      return { owner, url: (path: string, patientId = owner.patientId) => `/api/patients/${patientId}/documents${path.replace(':document', id)}`, id }
    }

    it.each(ROUTES)('AC-19 · %s %s · another account, an unknown and a malformed patient answer 404', async (method, path, body) => {
      // Arrange
      const { owner, url } = await withDraft()
      const stranger = await psychologist()

      // Act
      const responses = await Promise.all([owner.patientId, randomUUID(), 'abc'].map((id) => stranger.as(method, url(path, id)).send(body)))

      // Assert
      expect(responses.map(({ status, body: answer }) => [status, answer])).toEqual(Array(3).fill([404, { message: PATIENT_MESSAGES.notFound }]))
    })

    it.each(ROUTES)('AC-19 · %s %s · a colleague and the platform admin are refused', async (method, path, body) => {
      // Arrange
      const { owner, url } = await withDraft()
      const token = memberToken(t, owner, await psychologist())
      const admin = await platformAdmin(t, created)

      // Act
      const colleague = await request(t.app.getHttpServer())[method](url(path)).set('Authorization', `Bearer ${token}`).send(body)
      const platform = await admin.as(method, url(path)).send(body)

      // Assert
      expect([colleague.status, colleague.body]).toEqual([403, { message: DOCUMENT_MESSAGES.notYours }])
      expect([platform.status, platform.body]).toEqual([403, { message: SESSION_MESSAGES.noAccess }])
    })

    it.each(ROUTES)('AC-19 · %s %s · without an access token answers 401', async (method, path) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](`/api/patients/${randomUUID()}/documents${path}`)

      // Assert
      expect(response.status).toBe(401)
    })

    it.each(ROUTES.slice(3))('AC-19 · %s %s · a document of another patient, an unknown and a malformed one answer 404', async (method, path, body) => {
      // Arrange
      const { owner, id } = await withDraft()
      const other = await owner.addPatient('Pedro Reis')

      // Act
      const responses = await Promise.all(
        [id, randomUUID(), 'abc'].map((documentId) => owner.as(method, `/api/patients/${other}/documents${path.replace(':document', documentId)}`).send(body)),
      )

      // Assert
      expect(responses.map(({ status, body: answer }) => [status, answer])).toEqual(Array(3).fill([404, { message: DOCUMENT_MESSAGES.notFound }]))
    })

    it('AC-20 · neither the log nor an error carries the content nor the name of the patient', async () => {
      // Arrange
      t.logger.lines.length = 0
      const { owner, id } = await withDraft()
      const documents = documentsOf(owner)

      // Act
      const responses = [
        await documents.save(id, 5, { demand: 'Outro texto sigiloso' }),
        await documents.issue(id),
        await documents.create('report', { demand: 'sigiloso '.repeat(3_000) }),
        await documents.deliver(id, { name: 'Nome Sigiloso' }),
      ]

      // Assert
      expect(responses.map(({ status }) => status)).toEqual([409, 400, 400, 409])
      expect(JSON.stringify(responses.map(({ body }) => body as unknown))).not.toMatch(/sigiloso/i)
      expect(t.logger.lines.join('\n')).not.toMatch(/sigiloso/i)
    })
  })
})
