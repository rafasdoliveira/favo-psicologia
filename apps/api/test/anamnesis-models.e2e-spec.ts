import { ANAMNESIS_MESSAGES, anamnesisQuestions, PATIENT_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { platformAdmin } from './support/platform-admin'
import { memberToken, type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const COMPLETE = { interviewDate: '2026-12-01', mainComplaint: 'Ansiedade no trabalho.\n\nDesde março.' }
const FINISHED = { ...COMPLETE, occupation: 'Professora' }

// SPEC-019 · Choose the anamnesis model of each patient (needs the database from docker-compose.yml)
describe('anamnesis models', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  /** A psychologist whose patient has an adult anamnesis at revision 1. */
  async function withAdult(finish = false) {
    const owner = await signedInPsychologist(t, created)
    await owner.saveAnamnesis({ model: 'adult', revision: 0, answers: FINISHED, finish }).expect(200)
    return owner
  }

  function stored(owner: Psychologist) {
    return t.prisma.anamnesis.findUnique({ where: { patientId: owner.patientId }, include: { replaced: true } })
  }

  describe('the first save', () => {
    it('AC-6 · stores the model sent', async () => {
      // Arrange
      const owner = await signedInPsychologist(t, created)

      // Act
      const response = await owner.saveAnamnesis({ model: 'adult', revision: 0, answers: FINISHED })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ status: 'incomplete', model: 'adult', answers: FINISHED })
      expect((await stored(owner))?.model).toBe('adult')
    })

    it('AC-6 · without a model, stores the child and adolescent one', async () => {
      // Arrange
      const owner = await signedInPsychologist(t, created)

      // Act
      const response = await owner.saveAnamnesis({ revision: 0, answers: { school: 'Escola Azul' } })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.model).toBe('child_adolescent')
    })

    it('AC-14 · a model that does not exist is refused and nothing is stored', async () => {
      // Arrange
      const owner = await signedInPsychologist(t, created)

      // Act
      const response = await owner.saveAnamnesis({ model: 'couple', revision: 0, answers: COMPLETE })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ model: ANAMNESIS_MESSAGES.model })
      expect(await stored(owner)).toBeNull()
    })

    it('AC-8 · a question of the other model is refused and nothing is stored', async () => {
      // Arrange
      const owner = await signedInPsychologist(t, created)

      // Act
      const response = await owner.saveAnamnesis({ model: 'adult', revision: 0, answers: { school: 'Escola Azul' } })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ 'answers.school': ANAMNESIS_MESSAGES.unknownQuestion })
      expect(await stored(owner)).toBeNull()
    })

    it('AC-13 · of two tabs with different models, the second is outdated', async () => {
      // Arrange
      const owner = await withAdult()

      // Act
      const response = await owner.saveAnamnesis({ model: 'child_adolescent', revision: 0, answers: COMPLETE })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(ANAMNESIS_MESSAGES.outdated)
      expect(await stored(owner)).toMatchObject({ model: 'adult', revision: 1, answers: FINISHED })
    })

    it('AC-13 · of two first saves at once with different models, only one is stored', async () => {
      // Arrange
      const owner = await signedInPsychologist(t, created)

      // Act
      const responses = await Promise.all(
        ['adult', 'child_adolescent'].map((model) => owner.saveAnamnesis({ model, revision: 0, answers: COMPLETE })),
      )

      // Assert
      expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([200, 409])
      const winner = responses.find((response) => response.status === 200)
      expect((await stored(owner))?.model).toBe(winner?.body.model)
    })
  })

  describe('once started', () => {
    it.each([
      ['another model', { model: 'child_adolescent' }],
      ['no model', {}],
    ])('AC-7 · a save with %s is refused and changes nothing', async (_, model) => {
      // Arrange
      const owner = await withAdult()

      // Act
      const response = await owner.saveAnamnesis({ ...model, revision: 1, answers: COMPLETE })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(ANAMNESIS_MESSAGES.modelFixed)
      expect(await stored(owner)).toMatchObject({ model: 'adult', revision: 1, answers: FINISHED })
    })

    it('AC-7 · a correction with another model is refused and creates no version', async () => {
      // Arrange
      const owner = await withAdult(true)

      // Act
      const response = await owner.correctAnamnesis({ model: 'child_adolescent', revision: 1, answers: COMPLETE })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(ANAMNESIS_MESSAGES.modelFixed)
      expect(await stored(owner)).toMatchObject({ model: 'adult', version: 1, answers: FINISHED, replaced: [] })
    })

    it('AC-5 · stores every long answer of the adult model at its limit', async () => {
      // Arrange
      const owner = await withAdult()
      const long = anamnesisQuestions('adult').filter((question) => question.kind === 'long')
      const answers = Object.fromEntries(long.map(({ id }) => [id, 'ção €\n'.repeat(833)]))

      // Act
      const response = await owner.saveAnamnesis({ model: 'adult', revision: 1, answers })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.answers).toEqual(answers)
    })

    it('AC-5 · an adult one is finished and corrected', async () => {
      // Arrange
      const owner = await withAdult(true)

      // Act
      const response = await owner.correctAnamnesis({ model: 'adult', revision: 1, answers: COMPLETE })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ status: 'finished', model: 'adult', version: 2, answers: COMPLETE })
    })

    it.each([
      ['replaced', 1, FINISHED],
      ['current', 2, COMPLETE],
    ])('AC-10 · the %s version has the model of its anamnesis', async (_, number, answers) => {
      // Arrange
      const owner = await withAdult(true)
      await owner.correctAnamnesis({ model: 'adult', revision: 1, answers: COMPLETE }).expect(201)

      // Act
      const response = await owner.anamnesisVersion(number)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ number, model: 'adult', answers })
    })

    it('AC-12 · one stored without a model is a child and adolescent one', async () => {
      // Arrange
      const owner = await signedInPsychologist(t, created)
      await t.prisma.$executeRaw`
        INSERT INTO anamneses (id, account_id, patient_id, psychologist_id, answers, updated_at)
        VALUES (${randomUUID()}::uuid, ${owner.accountId}::uuid, ${owner.patientId}::uuid, ${owner.userId}::uuid, '{"school":"Escola Azul"}', now())`

      // Act
      const response = await owner.anamnesis()

      // Assert
      expect(response.body).toMatchObject({ model: 'child_adolescent', answers: { school: 'Escola Azul' } })
    })
  })

  describe('who can see it', () => {
    const routes = [
      ['get', ''],
      ['put', ''],
      ['post', '/corrections'],
      ['get', '/versions'],
      ['get', '/versions/1'],
    ] as const
    const body = { model: 'adult', revision: 1, answers: COMPLETE }

    it.each(routes)('AC-16 · another member of the account is refused, without the model (%s %s)', async (method, path) => {
      // Arrange
      const [owner, colleague] = [await withAdult(true), await signedInPsychologist(t, created)]
      const token = memberToken(t, owner, colleague)

      // Act
      const response = await request(t.app.getHttpServer())
        [method](`/api/patients/${owner.patientId}/anamnesis${path}`)
        .set('Authorization', `Bearer ${token}`)
        .send(method === 'get' ? undefined : body)

      // Assert
      expect(response.status).toBe(403)
      expect(response.body.message).toBe(ANAMNESIS_MESSAGES.notYours)
      expect(response.text).not.toContain('adult')
    })

    it.each(routes)('AC-16 · another account does not find it, without the model (%s %s)', async (method, path) => {
      // Arrange
      const [owner, stranger] = [await withAdult(true), await signedInPsychologist(t, created)]

      // Act
      const response = await stranger
        .as(method, `/api/patients/${owner.patientId}/anamnesis${path}`)
        .send(method === 'get' ? undefined : body)

      // Assert
      expect(response.status).toBe(404)
      expect(response.body.message).toBe(PATIENT_MESSAGES.notFound)
      expect(response.text).not.toContain('adult')
    })

    it.each(routes)('AC-16 · a platform admin has no access, without the model (%s %s)', async (method, path) => {
      // Arrange
      const [owner, admin] = [await withAdult(true), await platformAdmin(t, created)]

      // Act
      const response = await admin
        .as(method, `/api/patients/${owner.patientId}/anamnesis${path}`)
        .send(method === 'get' ? undefined : body)

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.noAccess })
    })

    it.each(routes)('AC-16 · without the access token there is no answer (%s %s)', async (method, path) => {
      // Arrange
      const owner = await withAdult(true)

      // Act
      const response = await request(t.app.getHttpServer())
        [method](`/api/patients/${owner.patientId}/anamnesis${path}`)
        .send(method === 'get' ? undefined : body)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body.message).toBe(SESSION_MESSAGES.signInRequired)
      expect(response.text).not.toContain('adult')
    })
  })
})
