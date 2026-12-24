import { addDays, AUTH_MESSAGES, PATIENT_MESSAGES, PROGRESS_NOTE_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { ProgressNote } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { memberToken, type Psychologist, scheduledIds, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const TEXT = 'Brincou com os bonecos.\n\nFalou da escola.'
const FIXED = 'Brincou com os carrinhos.\n\nFalou da escola.'
const SESSION = { date: '2026-12-01', time: '14:00', appointmentId: null }
const daysAgo = (days: number) => addDays(todayInSaoPaulo(), -days)

// SPEC-012 · Correct a progress note (needs the database from docker-compose.yml)
describe('progress note corrections', () => {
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

  /** A psychologist and one note of her patient, at version 1. */
  async function withNote(changes: object | ((owner: Psychologist) => Promise<object>) = {}, patientName?: string) {
    const owner = await signedInPsychologist(t, created, patientName)
    await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
    const note = { id: randomUUID(), ...SESSION, text: TEXT, ...(typeof changes === 'function' ? await changes(owner) : changes) }
    await owner.writeNote(note).expect(201)
    return { owner, note }
  }

  async function session(owner: Psychologist, changes: object = {}) {
    const [id] = await scheduledIds(owner, { date: daysAgo(2), time: '09:00', allowOverlap: true, ...changes })
    return id
  }

  const linked = async (owner: Psychologist) => ({ appointmentId: await session(owner) })

  function stored(noteId: string) {
    return t.prisma.progressNote.findUniqueOrThrow({ where: { id: noteId }, include: { replaced: true } })
  }

  describe('correcting', () => {
    it('AC-1 · stores the next version', async () => {
      // Arrange
      const { owner, note } = await withNote()

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, text: FIXED })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({
        id: note.id,
        sessionAt: '2026-12-01T17:00:00.000Z',
        text: FIXED,
        appointmentId: null,
        version: 2,
        correctedAt: expect.any(String),
      })
      expect(await stored(note.id)).toMatchObject({ version: 2, text: FIXED, replaced: [{ number: 1, text: TEXT }] })
    })

    it('AC-1 · reads the note as it is now', async () => {
      // Arrange
      const { owner, note } = await withNote()
      const corrected = await owner.correctNote(note.id, { version: 1, ...SESSION, text: FIXED }).expect(201)

      // Act
      const response = await owner.progressNote(note.id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual(corrected.body)
    })

    it('AC-2 · the first version stays exactly as written, with when it was saved and replaced', async () => {
      // Arrange
      const { owner, note } = await withNote(linked)
      const written = await stored(note.id)
      const corrected = await owner.correctNote(note.id, { version: 1, date: '2026-12-02', time: '10:00', text: FIXED, appointmentId: null }).expect(201)

      // Act
      const response = await owner.noteVersions(note.id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        versions: [
          { number: 2, date: '2026-12-02', time: '10:00', text: FIXED, appointmentId: null, savedAt: corrected.body.correctedAt, replacedAt: null },
          {
            number: 1,
            date: '2026-12-01',
            time: '14:00',
            text: TEXT,
            appointmentId: note.appointmentId,
            savedAt: written.createdAt.toISOString(),
            replacedAt: corrected.body.correctedAt,
          },
        ],
      })
    })

    it('AC-3 · lists every version, the newest first', async () => {
      // Arrange
      const { owner, note } = await withNote()
      const second = await owner.correctNote(note.id, { version: 1, ...SESSION, text: 'Segunda' }).expect(201)
      const third = await owner.correctNote(note.id, { version: 2, ...SESSION, text: 'Terceira' }).expect(201)

      // Act
      const response = await owner.noteVersions(note.id)

      // Assert
      expect(response.body.versions).toMatchObject([
        { number: 3, text: 'Terceira', replacedAt: null },
        { number: 2, text: 'Segunda', savedAt: second.body.correctedAt, replacedAt: third.body.correctedAt },
        { number: 1, text: TEXT, replacedAt: second.body.correctedAt },
      ])
    })

    it('AC-4 · a note never corrected has only version 1', async () => {
      // Arrange
      const { owner, note } = await withNote()

      // Act
      const response = await owner.noteVersions(note.id)

      // Assert
      expect(response.body.versions).toMatchObject([{ number: 1, text: TEXT, replacedAt: null }])
    })

    it('AC-5 · refuses a correction without any change', async () => {
      // Arrange
      const { owner, note } = await withNote()

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, text: TEXT })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.unchanged })
      expect(await stored(note.id)).toMatchObject({ version: 1, replaced: [] })
    })

    it('AC-6 · refuses fields against their rules', async () => {
      // Arrange
      const { owner, note } = await withNote()

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, date: daysAgo(-1), text: FIXED })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { date: PROGRESS_NOTE_MESSAGES.future } })
      expect(await stored(note.id)).toMatchObject({ version: 1, text: TEXT, replaced: [] })
    })

    it.each([
      ['not started', (owner: Psychologist) => session(owner, { date: daysAgo(-1) })],
      ['of another patient', async (owner: Psychologist) => session(owner, { patientId: await owner.addPatient('Pedro Reis') })],
      ['of another account', async () => session((await withNote()).owner)],
      [
        'cancelled',
        async (owner: Psychologist) => {
          const id = await session(owner)
          await owner.cancel(id, { scope: 'this' }).expect(200)
          return id
        },
      ],
      ['that does not exist', async () => randomUUID()],
    ])('AC-6 · refuses an appointment %s', async (_, appointment) => {
      // Arrange
      const { owner, note } = await withNote()
      const appointmentId = await appointment(owner)

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, text: FIXED, appointmentId })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { appointmentId: PROGRESS_NOTE_MESSAGES.appointment } })
      expect(await stored(note.id)).toMatchObject({ version: 1, replaced: [] })
    })

    it('AC-6 · refuses an appointment that has another note', async () => {
      // Arrange
      const { owner, note } = await withNote()
      const appointmentId = await session(owner)
      await owner.writeNote({ id: randomUUID(), ...SESSION, text: 'Outra', appointmentId }).expect(201)

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, text: FIXED, appointmentId })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.appointmentTaken })
      expect(await stored(note.id)).toMatchObject({ version: 1, replaced: [] })
    })

    it('AC-6 · of two notes corrected to the same appointment at once, only one gets it', async () => {
      // Arrange
      const { owner, note } = await withNote()
      const other = { id: randomUUID(), ...SESSION, text: 'Outra' }
      await owner.writeNote(other).expect(201)
      const appointmentId = await session(owner)

      // Act
      const responses = await Promise.all([note, other].map(({ id }) => owner.correctNote(id, { version: 1, ...SESSION, text: FIXED, appointmentId })))

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409])
      expect(responses.find(({ status }) => status === 409)!.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.appointmentTaken })
      expect(await t.prisma.progressNoteVersion.count({ where: { progressNoteId: { in: [note.id, other.id] } } })).toBe(1)
    })

    it.each([
      ['cancelled', (owner: Psychologist, id: string) => owner.cancel(id, { scope: 'this' })],
      [
        'moved to the future',
        (owner: Psychologist, id: string) =>
          owner.change(id, { date: daysAgo(-3), time: '10:00', durationMinutes: 50, type: 'session', notes: null, revision: 1, scope: 'this' }),
      ],
    ])('AC-6 · keeps the appointment the note has, even %s', async (_, act) => {
      // Arrange
      const { owner, note } = await withNote(linked)
      await act(owner, note.appointmentId!).expect(200)

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, text: FIXED, appointmentId: note.appointmentId })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ version: 2, appointmentId: note.appointmentId })
    })

    it('AC-7 · the note goes to the position of its new date', async () => {
      // Arrange
      const { owner, note } = await withNote()
      const newer = { id: randomUUID(), ...SESSION, date: '2026-12-05', text: 'Outra' }
      await owner.writeNote(newer).expect(201)
      await owner.correctNote(note.id, { version: 1, ...SESSION, date: '2026-12-10', text: TEXT }).expect(201)

      // Act
      const response = await owner.progressNotes()

      // Assert
      expect(response.body.notes.map(({ id }: ProgressNote) => id)).toEqual([note.id, newer.id])
    })

    it('AC-8 · an appointment taken out of a note accepts another', async () => {
      // Arrange
      const { owner, note } = await withNote(linked)
      await owner.correctNote(note.id, { version: 1, ...SESSION, text: TEXT }).expect(201)

      // Act
      const response = await owner.writeNote({ id: randomUUID(), ...SESSION, text: 'Outra', appointmentId: note.appointmentId })

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-9 · refuses a correction over an older version', async () => {
      // Arrange
      const { owner, note } = await withNote()
      await owner.correctNote(note.id, { version: 1, ...SESSION, text: FIXED }).expect(201)

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, text: 'Atrasada' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.outdated })
      expect(await stored(note.id)).toMatchObject({ version: 2, text: FIXED, replaced: [{ number: 1 }] })
    })

    it('AC-9 · of corrections of the same version at once, only one is stored', async () => {
      // Arrange
      const { owner, note } = await withNote()

      // Act
      const responses = await Promise.all(['A', 'B', 'C'].map((text) => owner.correctNote(note.id, { version: 1, ...SESSION, text })))

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409, 409])
      expect(await stored(note.id)).toMatchObject({ version: 2, replaced: [{ number: 1, text: TEXT }] })
    })
  })

  describe('access and secrecy', () => {
    type Route = readonly [method: 'get' | 'post', path: string]
    const routes: Route[] = [
      ['get', ''],
      ['post', '/corrections'],
      ['get', '/versions'],
    ]

    function call([method, path]: Route, patientId: string, noteId: string, token?: string) {
      const sent = request(t.app.getHttpServer())[method](`/api/patients/${patientId}/progress-notes/${noteId}${path}`)
      if (token) void sent.set('Authorization', `Bearer ${token}`)
      return method === 'post' ? sent.send({ version: 1, ...SESSION, text: FIXED }) : sent
    }

    it.each((['put', 'patch', 'delete'] as const).flatMap((method) => ['', '/versions', '/versions/1'].map((path) => [method, path] as const)))(
      'AC-11 · %s on the note%s changes nothing',
      async (method, path) => {
        // Arrange
        const { owner, note } = await withNote()

        // Act
        const response = await request(t.app.getHttpServer())
          [method](`/api/patients/${owner.patientId}/progress-notes/${note.id}${path}`)
          .set('Authorization', `Bearer ${memberToken(t, owner, owner)}`)
          .send({ text: FIXED })

        // Assert
        expect(response.status).toBe(404)
        expect(await stored(note.id)).toMatchObject({ version: 1, text: TEXT, replaced: [] })
      },
    )

    it.each(routes)("AC-12 · %s %s answers 404 for another account's patient", async (...route) => {
      // Arrange
      const { owner, note } = await withNote()
      const { owner: other } = await withNote()

      // Act
      const response = await call(route, owner.patientId, note.id, memberToken(t, other, other))

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
      expect((await stored(note.id)).version).toBe(1)
    })

    it.each(routes.flatMap((route) => [[...route, randomUUID()] as const, [...route, 'nao-e-um-id'] as const]))(
      'AC-12 · %s %s answers 404 for the patient %s',
      async (method, path, patientId) => {
        // Arrange
        const { owner, note } = await withNote()

        // Act
        const response = await call([method, path], patientId, note.id, memberToken(t, owner, owner))

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
      },
    )

    it.each(routes)('AC-12 · %s %s refuses another member of the account', async (...route) => {
      // Arrange
      const { owner, note } = await withNote()
      const { owner: colleague } = await withNote()

      // Act
      const response = await call(route, owner.patientId, note.id, memberToken(t, owner, colleague))

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.notYours })
      expect((await stored(note.id)).version).toBe(1)
    })

    it.each(routes)('AC-12 · %s %s answers 401 without an access token', async (...route) => {
      // Act
      const response = await call(route, randomUUID(), randomUUID())

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it.each(routes.flatMap((route) => [[...route, randomUUID()] as const, [...route, 'nao-e-um-id'] as const]))(
      'AC-13 · %s %s answers 404 for the note %s',
      async (method, path, noteId) => {
        // Arrange
        const { owner } = await withNote()

        // Act
        const response = await call([method, path], owner.patientId, noteId, memberToken(t, owner, owner))

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.notFound })
      },
    )

    it.each(routes)('AC-13 · %s %s answers 404 for the note of another patient', async (...route) => {
      // Arrange
      const { owner, note } = await withNote()
      const other = await owner.addPatient('Pedro Reis')
      await owner.saveAnamnesis({ revision: 0, answers: {} }, other).expect(200)

      // Act
      const response = await call(route, other, note.id, memberToken(t, owner, owner))

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.notFound })
      expect((await stored(note.id)).version).toBe(1)
    })

    it.each([
      ['a correction', { text: 'Relato sigiloso' }, 201],
      ['an invalid one', { text: 'Relato sigiloso', time: 'sigiloso' }, 400],
      ['an outdated one', { text: 'Relato sigiloso', version: 7 }, 409],
    ])('AC-15 · %s logs no text or name', async (_, changes, status) => {
      // Arrange
      const { owner, note } = await withNote({}, 'Lucas Sigiloso')
      t.logger.lines.length = 0

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, ...changes })

      // Assert
      expect(response.status).toBe(status)
      expect(t.logger.lines.join('\n') + (status === 201 ? '' : response.text)).not.toMatch(/sigiloso/i)
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-15 · an unexpected failure logs no text', async () => {
      // Arrange
      const { owner, note } = await withNote()
      t.logger.lines.length = 0
      jest.spyOn(t.prisma, '$transaction').mockRejectedValue(new Error('Failed with "Relato sigiloso"'))

      // Act
      const response = await owner.correctNote(note.id, { version: 1, ...SESSION, text: 'Relato sigiloso' })

      // Assert
      expect(response.status).toBe(500)
      expect(t.logger.lines).toHaveLength(1)
      expect(t.logger.lines.join('\n') + response.text).not.toContain('Relato sigiloso')
    })

    it.each([routes[0], routes[2]])('AC-15 · %s %s is not cached', async (...route) => {
      // Arrange
      const { owner, note } = await withNote()

      // Act
      const response = await call(route, owner.patientId, note.id, memberToken(t, owner, owner))

      // Assert
      expect(response.status).toBe(200)
      expect(response.headers['cache-control']).toBe('no-store')
    })
  })
})
