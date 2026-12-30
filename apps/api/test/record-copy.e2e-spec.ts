import { addDays, AUTH_MESSAGES, DOCUMENT_MESSAGES, formatDateBr, PATIENT_MESSAGES, RECORD_COPY_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { DocumentList, PsychologicalDocument } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { careOf } from './support/care'
import { documentsOf, recordCopy } from './support/documents'
import { platformAdmin } from './support/platform-admin'
import { memberToken, type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
const daysAgo = (days: number) => addDays(TODAY, -days)
const textOf = (document: PsychologicalDocument) => JSON.stringify(document.page!.sections)

// SPEC-027 · Prepare the whole record to hand over (needs the database from docker-compose.yml)
describe('copy of the whole record', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  const note = (owner: Psychologist, date: string, text: string, time = '10:00') =>
    owner.writeNote({ id: randomUUID(), date, time, text, appointmentId: null }).expect(201)

  /** With an anamnesis started, goals, two notes and a declaration issued. */
  async function withRecord() {
    const owner = await signedInPsychologist(t, created, 'Nome Sigiloso')
    await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
    await careOf(owner).goals({ demand: 'Demanda sigilosa' }).expect(201)
    await note(owner, daysAgo(10), 'Nota recente')
    await note(owner, daysAgo(40), 'Nota antiga')
    await documentsOf(owner).issued('declaration')
    return { owner, documents: documentsOf(owner) }
  }

  it('AC-2 · stores a copy with everything, already issued', async () => {
    // Arrange
    const { documents } = await withRecord()

    // Act
    const response = await documents.prepareRecord()

    // Assert
    expect(response.status).toBe(201)
    expect(response.headers['cache-control']).toBe('no-store')
    expect(response.body).toMatchObject({ type: 'record', status: 'issued', issuedOn: TODAY, delivery: null })
    const { title, subtitle, sections } = (response.body as PsychologicalDocument).page!
    expect(title).toBe('Prontuário psicológico')
    expect(subtitle).toBe(`De ${formatDateBr(daysAgo(40))} a ${formatDateBr(TODAY)}. Gerado em ${formatDateBr(TODAY)}.`)
    expect(sections.map((section) => section.title)).toEqual([
      '1. Identificação',
      '2. Demanda, objetivos e encerramento',
      '3. Anamnese',
      '4. Evoluções',
      '5. Documentos emitidos',
    ])
    expect(sections[3].blocks).toEqual([
      { label: `${formatDateBr(daysAgo(40))}, 10:00`, text: 'Nota antiga' },
      { label: `${formatDateBr(daysAgo(10))}, 10:00`, text: 'Nota recente' },
    ])
    expect(sections[4].blocks).toEqual([{ label: null, text: `Declaração, ${formatDateBr(TODAY)}.` }])
    expect((await documents.get(response.body.id)).body).toEqual(response.body)
  })

  it('AC-3 · leaves out the parts not marked', async () => {
    // Arrange
    const { documents } = await withRecord()

    // Act
    const response = await documents.prepareRecord({ parts: ['identification', 'notes'] })

    // Assert
    expect(textOf(response.body)).toContain('2. Evoluções')
    expect(textOf(response.body)).not.toMatch(/Demanda|Anamnese|Declaração/)
  })

  it('AC-4 · brings the notes of whole days of Brasília, and always the goals', async () => {
    // Arrange
    const { owner, documents } = await withRecord()
    await note(owner, daysAgo(20), 'Primeiro minuto', '00:00')
    await note(owner, daysAgo(15), 'Último minuto', '23:59')

    // Act
    const response = await documents.prepareRecord({ from: daysAgo(20), to: daysAgo(15) })

    // Assert
    const text = textOf(response.body)
    expect(text).toMatch(/Primeiro minuto.*Último minuto/)
    expect(text).toContain('Demanda sigilosa')
    expect(text).not.toMatch(/Nota recente|Nota antiga|Declaração/)
    expect(response.body.page.subtitle).toMatch(new RegExp(`^De ${formatDateBr(daysAgo(20))} a ${formatDateBr(daysAgo(15))}\\.`))
  })

  it('AC-4 · the whole record starts on the day of a referral or a closing older than the rest', async () => {
    // Arrange
    const owner = await signedInPsychologist(t, created, 'Nome Sigiloso')
    await careOf(owner).refer({ date: daysAgo(30) }).expect(201)
    await careOf(owner).close({ date: daysAgo(45) }).expect(201)

    // Act
    const response = await documentsOf(owner).prepareRecord()

    // Assert
    expect(response.body.page.subtitle).toMatch(new RegExp(`^De ${formatDateBr(daysAgo(45))} a ${formatDateBr(TODAY)}\\.`))
  })

  it.each([
    ['AC-3 · refuses without a part', { parts: [] }, { parts: RECORD_COPY_MESSAGES.parts }],
    ['AC-4 · refuses a period that ends before it starts', { from: TODAY, to: daysAgo(1) }, { to: RECORD_COPY_MESSAGES.period }],
    ['AC-4 · refuses a period that ends after today', { from: TODAY, to: daysAgo(-1) }, { to: RECORD_COPY_MESSAGES.period }],
  ])('%s, and makes no copy', async (_, changes, fields) => {
    // Arrange
    const { documents } = await withRecord()

    // Act
    const response = await documents.prepareRecord(changes)

    // Assert
    expect([response.status, response.body]).toEqual([400, { message: AUTH_MESSAGES.invalidData, fields }])
    expect((await documents.list()).body.recordCopy).toEqual({ latest: null, deliveredOn: null })
  })

  it('AC-6 · does not change with the record', async () => {
    // Arrange
    const { owner, documents } = await withRecord()
    const copy = (await documents.prepareRecord().expect(201)).body as PsychologicalDocument
    await careOf(owner).goals({ version: 1, demand: 'Outra demanda' }).expect(201)
    await note(owner, TODAY, 'Nota nova', '00:00')
    await owner.as('put', `/api/patients/${owner.patientId}`).send({ name: 'Nome Novo', birthDate: '1990-01-01', phone: '11912345678' }).expect(200)

    // Act
    const response = await documents.get(copy.id)

    // Assert
    expect(response.body).toEqual(copy)
  })

  it.each(['requester', 'other'])('AC-7 · is not delivered to who has no right to it: %s', async (to) => {
    // Arrange
    const { documents } = await withRecord()
    const { id } = (await documents.prepareRecord().expect(201)).body as PsychologicalDocument

    // Act
    const response = await documents.deliver(id, { to })

    // Assert
    expect([response.status, response.body.fields]).toEqual([400, { to: DOCUMENT_MESSAGES.recipient }])
    expect(((await documents.list()).body as DocumentList).recordCopy).toEqual({ latest: { id, issuedOn: TODAY, deliveredOn: null }, deliveredOn: null })
  })

  it('AC-8 · delivered to a guardian, it stays out of the list of documents', async () => {
    // Arrange
    const { documents } = await withRecord()
    const { id } = (await documents.prepareRecord().expect(201)).body as PsychologicalDocument
    await documents.deliver(id, { to: 'guardian', interview: false }).expect(201)

    // Act
    const after = (await documents.list()).body as DocumentList

    // Assert
    expect(after.recordCopy).toEqual({ latest: { id, issuedOn: TODAY, deliveredOn: TODAY }, deliveredOn: TODAY })
    expect(after.documents.map(({ type }) => type)).toEqual(['declaration'])
  })

  it('AC-9 · the same copy sent twice is made once, and another one with its id is refused', async () => {
    // Arrange
    const { documents } = await withRecord()
    const id = randomUUID()
    const first = await documents.prepareRecord({ id }).expect(201)

    // Act
    const again = await documents.prepareRecord({ id })
    const other = await documents.prepareRecord({ id, parts: ['notes'] })

    // Assert
    expect([again.status, again.body]).toEqual([200, first.body])
    expect([other.status, other.body]).toEqual([409, { message: DOCUMENT_MESSAGES.outdated }])
  })

  it('AC-10 · is refused to everyone else, and nothing is made', async () => {
    // Arrange
    const { owner, documents } = await withRecord()
    const stranger = await signedInPsychologist(t, created)
    const admin = await platformAdmin(t, created)
    const url = `${documents.url}/record`
    const http = () => request(t.app.getHttpServer()).post(url)

    // Act
    const responses = [
      await stranger.as('post', url).send(recordCopy()),
      await http().set('Authorization', `Bearer ${memberToken(t, owner, stranger)}`).send(recordCopy()),
      await admin.as('post', url).send(recordCopy()),
      await http().send(recordCopy()),
    ]

    // Assert
    expect(responses.map(({ status, body }) => [status, body.message])).toEqual([
      [404, PATIENT_MESSAGES.notFound],
      [403, DOCUMENT_MESSAGES.notYours],
      [403, SESSION_MESSAGES.noAccess],
      [401, expect.any(String)],
    ])
    expect((await documents.list()).body.recordCopy.latest).toBeNull()
  })

  it('AC-11 · neither the log nor an error carries the record nor the name of the patient', async () => {
    // Arrange
    t.logger.lines.length = 0
    const { documents } = await withRecord()
    const id = randomUUID()
    await documents.prepareRecord({ id }).expect(201)

    // Act
    const responses = [await documents.prepareRecord({ id, parts: ['notes'] }), await documents.prepareRecord({ parts: [] })]

    // Assert
    const said = [...t.logger.lines, JSON.stringify(responses.map(({ body }) => body as unknown))].join('\n')
    expect(said).not.toMatch(/sigilos|Nota /i)
  })
})
