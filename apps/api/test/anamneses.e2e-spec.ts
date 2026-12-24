import { ANAMNESIS_MESSAGES, anamnesisQuestions, AUTH_MESSAGES, PATIENT_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import { JwtService } from '@nestjs/jwt'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { ACCESS_TOKEN_TYPE } from '../src/auth/session.service'
import { type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const COMPLETE = { interviewDate: '2026-12-01', mainComplaint: 'Medo de dormir no escuro.\n\nDesde março.' }

// SPEC-009 · Fill in the anamnesis of a patient (needs the database from docker-compose.yml)
describe('anamneses', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  function psychologist(patientName?: string) {
    return signedInPsychologist(t, created, patientName)
  }

  /** A psychologist whose patient has an anamnesis with these answers, at revision 1. */
  async function withAnamnesis(answers: object = COMPLETE, finish = false) {
    const owner = await psychologist()
    await owner.saveAnamnesis({ revision: 0, answers, finish }).expect(200)
    return owner
  }

  function stored(owner: Psychologist) {
    return t.prisma.anamnesis.findUnique({ where: { patientId: owner.patientId } })
  }

  describe('filling in', () => {
    it('before the first save, answers that it was not started', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.anamnesis()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ status: 'not_started', model: null, revision: 0, answers: {}, startedAt: null, updatedAt: null, finishedAt: null, version: null, correctedAt: null, psychologist: null })
    })

    it('AC-4 · saves it unfinished', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.saveAnamnesis({ revision: 0, answers: { school: 'Escola Azul' } })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ status: 'incomplete', revision: 1, answers: { school: 'Escola Azul' }, finishedAt: null })
    })

    it('AC-5 · gives every answer back as it was saved', async () => {
      // Arrange
      const answers = { ...COMPLETE, plannedChild: 'no', emergencyPhone: '11912345678' }
      const owner = await withAnamnesis(answers)

      // Act
      const response = await owner.anamnesis()

      // Assert
      expect(response.body.answers).toEqual(answers)
    })

    it('AC-5 · stores every long answer at its limit', async () => {
      // Arrange
      const owner = await psychologist()
      const long = anamnesisQuestions('child_adolescent').filter((question) => question.kind === 'long')
      const answers = Object.fromEntries(long.map(({ id }) => [id, 'ção €\n'.repeat(833)]))

      // Act
      const response = await owner.saveAnamnesis({ revision: 0, answers })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.answers).toEqual(answers)
    })

    it('AC-6 · an answer that was cleared is no longer stored', async () => {
      // Arrange
      const owner = await withAnamnesis({ plannedChild: 'yes', school: 'Escola Azul' })

      // Act
      const response = await owner.saveAnamnesis({ revision: 1, answers: { plannedChild: '', school: 'Escola Azul' } })

      // Assert
      expect(response.body).toMatchObject({ revision: 2, answers: { school: 'Escola Azul' } })
      expect((await stored(owner))?.answers).toEqual({ school: 'Escola Azul' })
    })

    it('AC-7 · accepts a child', async () => {
      // Arrange
      const owner = await psychologist()
      const childId = await owner.addChild()

      // Act
      const response = await owner.saveAnamnesis({ revision: 0, answers: COMPLETE }, childId)

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-7 · accepts an adult who is inactive', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.deactivate(owner.patientId).expect(200)

      // Act
      const response = await owner.saveAnamnesis({ revision: 0, answers: COMPLETE })

      // Assert
      expect(response.status).toBe(200)
    })
  })

  describe('finishing', () => {
    it('AC-8 · finishes with the required answers', async () => {
      // Arrange
      const owner = await withAnamnesis()

      // Act
      const response = await owner.saveAnamnesis({ revision: 1, answers: COMPLETE, finish: true })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ status: 'finished', revision: 2, answers: COMPLETE })
      expect(Date.now() - new Date(response.body.finishedAt).getTime()).toBeLessThan(60_000)
    })

    it('AC-9 · refuses to finish without a required answer, and changes nothing', async () => {
      // Arrange
      const owner = await withAnamnesis()

      // Act
      const response = await owner.saveAnamnesis({ revision: 1, answers: { interviewDate: '2026-12-01' }, finish: true })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { 'answers.mainComplaint': ANAMNESIS_MESSAGES.required } })
      expect(await stored(owner)).toMatchObject({ revision: 1, answers: COMPLETE, finishedAt: null })
    })

    it('AC-11 · a finished one does not change', async () => {
      // Arrange
      const owner = await withAnamnesis(COMPLETE, true)

      // Act
      const response = await owner.saveAnamnesis({ revision: 1, answers: { ...COMPLETE, school: 'Outra' } })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.alreadyFinished })
      expect(await stored(owner)).toMatchObject({ revision: 1, answers: COMPLETE })
    })
  })

  describe('errors', () => {
    it.each([
      ['an answer against its rule', { plannedChild: 'talvez' }, { 'answers.plannedChild': ANAMNESIS_MESSAGES.yesNo }],
      ['an unknown question', { cor: 'azul' }, { 'answers.cor': ANAMNESIS_MESSAGES.unknownQuestion }],
    ])('AC-13 · refuses %s and stores nothing', async (_, answers, fields) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.saveAnamnesis({ revision: 0, answers: { ...COMPLETE, ...answers } })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields })
      expect(await stored(owner)).toBeNull()
    })

    it.each([
      ['an older revision', 1],
      ['a first save, when it was already started', 0],
    ])('AC-14 · refuses %s', async (_, revision) => {
      // Arrange
      const owner = await withAnamnesis()
      await owner.saveAnamnesis({ revision: 1, answers: { ...COMPLETE, school: 'Escola Azul' } }).expect(200)

      // Act
      const response = await owner.saveAnamnesis({ revision, answers: {} })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.outdated })
      expect(await stored(owner)).toMatchObject({ revision: 2, answers: { ...COMPLETE, school: 'Escola Azul' } })
    })

    it.each([
      ['first saves', 0],
      ['saves of the same revision', 1],
    ])('AC-14 · of %s at once, only one is stored', async (_, revision) => {
      // Arrange
      const owner = revision === 0 ? await psychologist() : await withAnamnesis()

      // Act
      const responses = await Promise.all(
        ['A', 'B', 'C'].map((school) => owner.saveAnamnesis({ revision, answers: { ...COMPLETE, school } })),
      )

      // Assert
      expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([200, 409, 409])
      expect((await stored(owner))?.revision).toBe(revision + 1)
    })
  })

  describe('access and secrecy', () => {
    const calls = {
      read: (owner: Psychologist, id?: string) => owner.anamnesis(id),
      save: (owner: Psychologist, id?: string) => owner.saveAnamnesis({ revision: 1, answers: {} }, id),
    }
    const routes = ['read', 'save'] as const

    it.each(routes)("AC-18 · %s answers 404 for another account's patient", async (route) => {
      // Arrange
      const owner = await withAnamnesis()
      const other = await psychologist()

      // Act
      const response = await calls[route](other, owner.patientId)

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
      expect((await stored(owner))?.answers).toEqual(COMPLETE)
    })

    it.each(routes.flatMap((route) => [[route, randomUUID()] as const, [route, 'nao-e-um-id'] as const]))(
      'AC-18 · %s answers 404 for the id %s',
      async (route, id) => {
        // Arrange
        const owner = await psychologist()

        // Act
        const response = await calls[route](owner, id)

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
      },
    )

    it.each(['get', 'put'] as const)('AC-19 · another member of the account is refused (%s)', async (method) => {
      // Arrange
      const owner = await withAnamnesis()
      const colleague = await psychologist()
      // What the sign-in gives a member of this account
      const token = t.app
        .get(JwtService, { strict: false })
        .sign({ sub: colleague.userId, acc: owner.accountId, sid: randomUUID(), typ: ACCESS_TOKEN_TYPE })

      // Act
      const response = await request(t.app.getHttpServer())
        [method](`/api/patients/${owner.patientId}/anamnesis`)
        .set('Authorization', `Bearer ${token}`)
        .send(method === 'put' ? { revision: 1, answers: {} } : undefined)

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.notYours })
      expect((await stored(owner))?.answers).toEqual(COMPLETE)
    })

    it.each(['get', 'put'] as const)('AC-20 · %s answers 401 without an access token', async (method) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](`/api/patients/${randomUUID()}/anamnesis`)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it.each([
      ['a save', { revision: 0, answers: { mainComplaint: 'Relato sigiloso' } }, 200],
      ['an invalid answer', { revision: 0, answers: { interviewDate: 'Relato sigiloso' } }, 400],
      ['an outdated save', { revision: 7, answers: { mainComplaint: 'Relato sigiloso' } }, 409],
    ])('AC-21 · %s logs no answer or name', async (_, body, status) => {
      // Arrange
      const owner = await psychologist('Lucas Sigiloso')
      t.logger.lines.length = 0

      // Act
      const response = await owner.saveAnamnesis(body)

      // Assert
      expect(response.status).toBe(status)
      const seen = t.logger.lines.join('\n') + (status === 200 ? '' : JSON.stringify(response.body))
      expect(seen).not.toMatch(/sigiloso/i)
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-21 · an unexpected failure logs no answer', async () => {
      // Arrange
      const owner = await psychologist()
      t.logger.lines.length = 0
      const create = jest.spyOn(t.prisma.anamnesis, 'create').mockRejectedValue(new Error('Failed with "Relato sigiloso"'))

      // Act
      const response = await owner.saveAnamnesis({ revision: 0, answers: { mainComplaint: 'Relato sigiloso' } })
      create.mockRestore()

      // Assert
      expect(response.status).toBe(500)
      expect(t.logger.lines).toHaveLength(1)
      expect(t.logger.lines.join('\n') + response.text).not.toContain('Relato sigiloso')
    })

    it('AC-21 · reading it is not cached', async () => {
      // Arrange
      const owner = await withAnamnesis()

      // Act
      const response = await owner.anamnesis()

      // Assert
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-22 · no route deletes it', async () => {
      // Arrange
      const owner = await withAnamnesis()

      // Act
      const response = await owner.deleteAnamnesis()

      // Assert
      expect(response.status).toBe(404)
      expect((await stored(owner))?.answers).toEqual(COMPLETE)
    })
  })
})
