import { ANAMNESIS_MESSAGES, AUTH_MESSAGES, PATIENT_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import { JwtService } from '@nestjs/jwt'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { ACCESS_TOKEN_TYPE } from '../src/auth/session.service'
import { type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const FIRST = { interviewDate: '2026-12-01', mainComplaint: 'Medo de dormir no escuro.\n\nDesde março.' }
const SECOND = { ...FIRST, school: 'Escola Azul' }
const THIRD = { ...FIRST, school: 'Escola Verde' }

// SPEC-010 · Print and correct the anamnesis (needs the database from docker-compose.yml)
describe('anamnesis versions', () => {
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

  /** A psychologist whose patient has a finished anamnesis, at revision 1, corrected to each of `corrections`. */
  async function withFinished(...corrections: object[]) {
    const owner = await psychologist()
    await owner.saveAnamnesis({ revision: 0, answers: FIRST, finish: true }).expect(200)
    for (const [index, answers] of corrections.entries()) {
      await owner.correctAnamnesis({ revision: index + 1, answers }).expect(201)
    }
    return owner
  }

  const numbersOf = async (owner: Psychologist) =>
    ((await owner.anamnesisVersions()).body.versions as { number: number }[]).map((version) => version.number)

  describe('correcting', () => {
    it('AC-1 · a correction is the next version, with all the answers', async () => {
      // Arrange
      const owner = await withFinished()

      // Act
      const response = await owner.correctAnamnesis({ revision: 1, answers: SECOND })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ status: 'finished', version: 2, revision: 2, answers: SECOND })
      expect((await owner.anamnesis()).body).toEqual(response.body)
    })

    it('AC-2 · version 1 stays exactly as it was finished', async () => {
      // Arrange
      const owner = await withFinished()
      const { finishedAt } = (await owner.anamnesis()).body
      await owner.correctAnamnesis({ revision: 1, answers: SECOND }).expect(201)
      await owner.correctAnamnesis({ revision: 2, answers: THIRD }).expect(201)

      // Act
      const response = await owner.anamnesisVersion(1)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ number: 1, answers: FIRST, savedAt: finishedAt })
      expect(response.body.replacedAt > finishedAt).toBe(true)
    })

    it('AC-3 · without any change, no version is created', async () => {
      // Arrange
      const owner = await withFinished()

      // Act
      const response = await owner.correctAnamnesis({ revision: 1, answers: { ...FIRST, school: ' ' } })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.unchanged })
      expect(await numbersOf(owner)).toEqual([1])
    })

    it.each([
      ['erases a required answer', { mainComplaint: '' }, { 'answers.mainComplaint': ANAMNESIS_MESSAGES.required }],
      ['breaks the rule of an answer', { plannedChild: 'talvez' }, { 'answers.plannedChild': ANAMNESIS_MESSAGES.yesNo }],
    ])('AC-4 · refuses a correction that %s', async (_, change, fields) => {
      // Arrange
      const owner = await withFinished()

      // Act
      const response = await owner.correctAnamnesis({ revision: 1, answers: { ...SECOND, ...change } })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields })
      expect(await numbersOf(owner)).toEqual([1])
    })

    it('AC-5 · refuses a correction over an older revision', async () => {
      // Arrange
      const owner = await withFinished(SECOND)

      // Act
      const response = await owner.correctAnamnesis({ revision: 1, answers: THIRD })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.outdated })
      expect((await owner.anamnesis()).body).toMatchObject({ version: 2, answers: SECOND })
    })

    it('AC-5 · of corrections at once, only one creates a version', async () => {
      // Arrange
      const owner = await withFinished()

      // Act
      const responses = await Promise.all(
        ['A', 'B', 'C'].map((school) => owner.correctAnamnesis({ revision: 1, answers: { ...FIRST, school } })),
      )

      // Assert
      expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([201, 409, 409])
      expect(await numbersOf(owner)).toEqual([2, 1])
    })

    it('AC-6 · refuses to correct one not started', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.correctAnamnesis({ revision: 0, answers: FIRST })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.notFinished })
    })

    it('AC-6 · refuses to correct an incomplete one', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.saveAnamnesis({ revision: 0, answers: FIRST }).expect(200)

      // Act
      const response = await owner.correctAnamnesis({ revision: 1, answers: SECOND })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.notFinished })
    })
  })

  describe('history', () => {
    it('AC-8 · lists the versions, the newest first, without answers', async () => {
      // Arrange
      const owner = await withFinished(SECOND, THIRD)

      // Act
      const response = await owner.anamnesisVersions()

      // Assert
      expect(response.status).toBe(200)
      const { versions } = response.body as { versions: { number: number; savedAt: string }[] }
      expect(versions.map((version) => Object.keys(version))).toEqual(Array(3).fill(['number', 'savedAt']))
      expect(versions.map((version) => version.number)).toEqual([3, 2, 1])
      expect([...versions].sort((a, b) => b.savedAt.localeCompare(a.savedAt))).toEqual(versions)
    })

    it('AC-9 · the current version has no date of replacement, and the one before has its date', async () => {
      // Arrange
      const owner = await withFinished(SECOND)
      const before = (await owner.anamnesisVersion(1)).body

      // Act
      const response = await owner.anamnesisVersion(2)

      // Assert
      expect(response.body).toMatchObject({ number: 2, answers: SECOND, replacedAt: null })
      expect(before.replacedAt).toBe(response.body.savedAt)
    })

    it('AC-10 · an unfinished one has no versions', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.saveAnamnesis({ revision: 0, answers: FIRST }).expect(200)

      // Act
      const response = await owner.anamnesisVersions()

      // Assert
      expect(response.body).toEqual({ versions: [] })
    })

    it.each(['3', '0', '-1', '1.5', '01', 'abc', '99999999999'])('AC-11 · answers 404 for the version %s', async (number) => {
      // Arrange
      const owner = await withFinished(SECOND)

      // Act
      const response = await owner.anamnesisVersion(number)

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.versionNotFound })
    })

    it.each(['put', 'patch', 'delete'] as const)('AC-12 · no route changes a version (%s)', async (method) => {
      // Arrange
      const owner = await withFinished(SECOND)

      // Act
      const response = await owner.onAnamnesisVersion(method, 1).send({ answers: THIRD })

      // Assert
      expect(response.status).toBe(404)
      expect((await owner.anamnesisVersion(1)).body.answers).toEqual(FIRST)
    })

    it('AC-14 · carries the name and the CRP of who filled it in', async () => {
      // Arrange
      const owner = await withFinished(SECOND)
      const { name, crp } = await t.prisma.user.findUniqueOrThrow({ where: { id: owner.userId } })

      // Act
      const responses = [await owner.anamnesis(), await owner.anamnesisVersion(1)]

      // Assert
      expect(responses.map((response) => response.body.psychologist)).toEqual([{ name, crp }, { name, crp }])
    })
  })

  describe('errors and access', () => {
    const ROUTES = [
      ['post', 'corrections'],
      ['get', 'versions'],
      ['get', 'versions/1'],
    ] as const

    function call(route: readonly ['get' | 'post', string], patientId: string, token?: string) {
      const [method, path] = route
      const sent = request(t.app.getHttpServer())[method](`/api/patients/${patientId}/anamnesis/${path}`)
      if (token) void sent.set('Authorization', `Bearer ${token}`)
      return method === 'post' ? sent.send({ revision: 1, answers: SECOND }) : sent
    }

    function tokenOf(userId: string, accountId: string) {
      return t.app.get(JwtService, { strict: false }).sign({ sub: userId, acc: accountId, sid: randomUUID(), typ: ACCESS_TOKEN_TYPE })
    }

    it.each(ROUTES)("AC-17 · %s %s answers 404 for another account's patient", async (...route) => {
      // Arrange
      const owner = await withFinished()
      const other = await psychologist()

      // Act
      const response = await call(route, owner.patientId, tokenOf(other.userId, other.accountId))

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
    })

    it.each(ROUTES)('AC-17 · %s %s answers 404 for an invalid id', async (...route) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await call(route, 'nao-e-um-id', tokenOf(owner.userId, owner.accountId))

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
    })

    it.each(ROUTES)('AC-17 · %s %s refuses another member of the account', async (...route) => {
      // Arrange
      const owner = await withFinished()
      const colleague = await psychologist()

      // Act
      const response = await call(route, owner.patientId, tokenOf(colleague.userId, owner.accountId))

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: ANAMNESIS_MESSAGES.notYours })
      expect(await numbersOf(owner)).toEqual([1])
    })

    it.each(ROUTES)('AC-17 · %s %s answers 401 without an access token', async (...route) => {
      // Act
      const response = await call(route, randomUUID())

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it.each([
      ['a correction', { revision: 1, answers: { ...FIRST, school: 'Relato sigiloso' } }, 201],
      ['an invalid one', { revision: 1, answers: { ...FIRST, plannedChild: 'Relato sigiloso' } }, 400],
      ['an outdated one', { revision: 9, answers: { ...FIRST, school: 'Relato sigiloso' } }, 409],
    ])('AC-19 · %s logs no answer or name and is not cached', async (_, body, status) => {
      // Arrange
      const owner = await psychologist('Lucas Sigiloso')
      await owner.saveAnamnesis({ revision: 0, answers: FIRST, finish: true }).expect(200)
      t.logger.lines.length = 0

      // Act
      const response = await owner.correctAnamnesis(body)

      // Assert
      expect(response.status).toBe(status)
      expect(t.logger.lines.join('\n') + (status === 201 ? '' : response.text)).not.toMatch(/sigiloso/i)
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-19 · the versions are not cached', async () => {
      // Arrange
      const owner = await withFinished()

      // Act
      const responses = [await owner.anamnesisVersions(), await owner.anamnesisVersion(1)]

      // Assert
      expect(responses.map((response) => response.headers['cache-control'])).toEqual(['no-store', 'no-store'])
    })
  })
})
