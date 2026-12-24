import { addDays, AUTH_MESSAGES, PATIENT_MESSAGES, PROGRESS_NOTE_MESSAGES, SESSION_MESSAGES, saoPauloInstant, todayInSaoPaulo } from '@favo/shared'
import type { ProgressNote } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { memberToken, type Psychologist, scheduledIds, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const TEXT = 'Brincou com os bonecos.\n\nFalou da escola.'
const daysAgo = (days: number) => addDays(todayInSaoPaulo(), -days)

function note(changes: object = {}) {
  return { id: randomUUID(), date: '2026-12-01', time: '14:00', text: TEXT, ...changes }
}

// SPEC-011 · Write and read progress notes (needs the database from docker-compose.yml)
describe('progress notes', () => {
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

  function psychologist(patientName?: string) {
    return signedInPsychologist(t, created, patientName)
  }

  /** A psychologist whose patient has an anamnesis started and not finished. */
  async function ready(patientName?: string) {
    const owner = await psychologist(patientName)
    await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
    return owner
  }

  async function session(owner: Psychologist, changes: object = {}) {
    const [id] = await scheduledIds(owner, { date: daysAgo(2), time: '09:00', allowOverlap: true, ...changes })
    return id
  }

  function stored(owner: Psychologist) {
    return t.prisma.progressNote.findMany({ where: { accountId: owner.accountId } })
  }

  function storedId(id: string) {
    return t.prisma.progressNote.findUnique({ where: { id } })
  }

  describe('writing', () => {
    it('AC-1 · stores the note', async () => {
      // Arrange
      const owner = await ready()
      const sent = note()

      // Act
      const response = await owner.writeNote(sent)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ id: sent.id, sessionAt: '2026-12-01T17:00:00.000Z', text: TEXT, appointmentId: null, version: 1, correctedAt: null })
      expect(await storedId(sent.id)).toMatchObject({
        accountId: owner.accountId,
        patientId: owner.patientId,
        psychologistId: owner.userId,
        sessionAt: new Date('2026-12-01T17:00:00.000Z'),
        text: TEXT,
        appointmentId: null,
      })
    })

    it('AC-3 · stores it linked to the appointment, with the date and time sent', async () => {
      // Arrange
      const owner = await ready()
      const appointmentId = await session(owner)
      const sent = note({ date: daysAgo(2), time: '09:15', appointmentId })

      // Act
      const response = await owner.writeNote(sent)

      // Assert
      expect(response.status).toBe(201)
      expect(await storedId(sent.id)).toMatchObject({ appointmentId, sessionAt: saoPauloInstant(daysAgo(2), '09:15') })
    })

    it('AC-3 · offers the sessions that can be linked, the most recent first', async () => {
      // Arrange
      const owner = await ready()
      const other = await owner.addPatient('Pedro Reis')
      const older = await session(owner, { date: daysAgo(5) })
      const recent = await session(owner, { date: daysAgo(1), type: 'parent_guidance', notes: 'Observação sigilosa' })
      await session(owner, { date: daysAgo(-1) })
      await session(owner, { patientId: other })
      await owner.cancel(await session(owner), { scope: 'this' }).expect(200)
      await owner.writeNote(note({ appointmentId: await session(owner) })).expect(201)

      // Act
      const response = await owner.linkableAppointments()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        appointments: [
          { id: recent, start: saoPauloInstant(daysAgo(1), '09:00').toISOString(), type: 'parent_guidance' },
          { id: older, start: saoPauloInstant(daysAgo(5), '09:00').toISOString(), type: 'session' },
        ],
      })
    })

    it('AC-3 · offers at most the 20 most recent', async () => {
      // Arrange
      const owner = await ready()
      const ids = await scheduledIds(owner, { date: daysAgo(30), time: '09:00', repeat: { frequency: 'daily', count: 22 } })

      // Act
      const response = await owner.linkableAppointments()

      // Assert
      expect(response.body.appointments.map(({ id }: { id: string }) => id)).toEqual(ids.slice(2).reverse())
    })

    it('AC-4 · an appointment tells the note it has', async () => {
      // Arrange
      const owner = await ready()
      const appointmentId = await session(owner)
      const sent = note({ appointmentId })
      await owner.writeNote(sent).expect(201)

      // Act
      const response = await owner.get(appointmentId)

      // Assert
      expect(response.body.progressNoteId).toBe(sent.id)
    })

    it('AC-4 · an appointment without a note says so', async () => {
      // Arrange
      const owner = await ready()
      const appointmentId = await session(owner)

      // Act
      const response = await owner.get(appointmentId)

      // Assert
      expect(response.body.progressNoteId).toBeNull()
    })

    it('AC-6 · refuses it without an anamnesis', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.writeNote(note())

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.anamnesisFirst })
      expect(await stored(owner)).toEqual([])
    })

    it('AC-7 · accepts an inactive patient whose anamnesis is not finished', async () => {
      // Arrange
      const owner = await ready()
      await owner.deactivate(owner.patientId).expect(200)

      // Act
      const response = await owner.writeNote(note())

      // Assert
      expect(response.status).toBe(201)
      expect(await stored(owner)).toHaveLength(1)
    })

    it('AC-8 · refuses fields against their rules and stores nothing', async () => {
      // Arrange
      const owner = await ready()

      // Act
      const response = await owner.writeNote(note({ date: daysAgo(-1), time: '9h', text: ' ' }))

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        message: AUTH_MESSAGES.invalidData,
        fields: { time: PROGRESS_NOTE_MESSAGES.time, text: PROGRESS_NOTE_MESSAGES.text },
      })
      expect(await stored(owner)).toEqual([])
    })

    it('AC-8 · refuses a session that did not happen yet', async () => {
      // Arrange
      const owner = await ready()

      // Act
      const response = await owner.writeNote(note({ date: daysAgo(-1) }))

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ date: PROGRESS_NOTE_MESSAGES.future })
      expect(await stored(owner)).toEqual([])
    })

    const unlinkable: [string, (owner: Psychologist) => Promise<string>][] = [
      ['of another patient', async (owner) => session(owner, { patientId: await owner.addPatient('Pedro Reis') })],
      ['of another account', async () => session(await psychologist())],
      ['not started', (owner) => session(owner, { date: daysAgo(-1) })],
      [
        'cancelled',
        async (owner) => {
          const id = await session(owner)
          await owner.cancel(id, { scope: 'this' }).expect(200)
          return id
        },
      ],
      ['that does not exist', async () => randomUUID()],
      ['with an invalid id', async () => 'nao-e-um-id'],
    ]

    it.each(unlinkable)('AC-9 · refuses an appointment %s', async (_, appointment) => {
      // Arrange
      const owner = await ready()
      const appointmentId = await appointment(owner)

      // Act
      const response = await owner.writeNote(note({ appointmentId }))

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { appointmentId: PROGRESS_NOTE_MESSAGES.appointment } })
      expect(await stored(owner)).toEqual([])
    })

    it('AC-10 · refuses a second note of an appointment', async () => {
      // Arrange
      const owner = await ready()
      const appointmentId = await session(owner)
      const first = note({ appointmentId })
      await owner.writeNote(first).expect(201)

      // Act
      const response = await owner.writeNote(note({ appointmentId }))

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.appointmentTaken })
      expect((await stored(owner)).map(({ id }) => id)).toEqual([first.id])
    })

    it('AC-10 · of notes of an appointment sent at once, only one is stored', async () => {
      // Arrange
      const owner = await ready()
      const appointmentId = await session(owner)

      // Act
      const responses = await Promise.all([1, 2, 3].map(() => owner.writeNote(note({ appointmentId }))))

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409, 409])
      expect(responses.filter(({ status }) => status === 409).map(({ body }) => body)).toEqual(
        Array(2).fill({ message: PROGRESS_NOTE_MESSAGES.appointmentTaken }),
      )
      expect(await stored(owner)).toHaveLength(1)
    })

    it('AC-11 · the same note sent again is answered, not stored twice, even if its appointment was cancelled', async () => {
      // Arrange
      const owner = await ready()
      const appointmentId = await session(owner)
      const sent = note({ appointmentId })
      const first = await owner.writeNote(sent).expect(201)
      await owner.cancel(appointmentId, { scope: 'this' }).expect(200)

      // Act
      const response = await owner.writeNote(sent)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual(first.body)
      expect(await stored(owner)).toHaveLength(1)
    })

    it('AC-11 · the same note is recognized with the id of the patient in uppercase', async () => {
      // Arrange
      const owner = await ready()
      const sent = note()
      await owner.writeNote(sent).expect(201)

      // Act
      const response = await owner.writeNote(sent, owner.patientId.toUpperCase())

      // Assert
      expect(response.status).toBe(200)
    })

    it('AC-11 · the same note is recognized when it is stored right after being looked for', async () => {
      // Arrange
      const owner = await ready()
      const sent = note({ appointmentId: await session(owner) })
      await owner.writeNote(sent).expect(201)
      const lookup = jest.spyOn(t.prisma.progressNote, 'findFirst').mockResolvedValueOnce(null)

      // Act
      const response = await owner.writeNote(sent)

      // Assert
      expect(lookup).toHaveBeenCalledTimes(2)
      expect(response.status).toBe(200)
      expect(await stored(owner)).toHaveLength(1)
    })

    it('AC-11 · the same note sent at once is stored once', async () => {
      // Arrange
      const owner = await ready()
      const sent = note({ appointmentId: await session(owner) })

      // Act
      const responses = await Promise.all([1, 2, 3].map(() => owner.writeNote(sent)))

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([200, 200, 201])
      expect(await stored(owner)).toHaveLength(1)
    })

    it.each([
      ['text', { text: 'Outro texto' }],
      ['time', { time: '14:01' }],
    ])('AC-11 · refuses the same id with another %s', async (_, changes) => {
      // Arrange
      const owner = await ready()
      const sent = note()
      await owner.writeNote(sent).expect(201)

      // Act
      const response = await owner.writeNote({ ...sent, ...changes })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.alreadySaved })
      expect(await stored(owner)).toMatchObject([{ text: TEXT, sessionAt: new Date('2026-12-01T17:00:00.000Z') }])
    })

    it('AC-11 · refuses the same id with another appointment', async () => {
      // Arrange
      const owner = await ready()
      const sent = note()
      await owner.writeNote(sent).expect(201)
      const appointmentId = await session(owner)

      // Act
      const response = await owner.writeNote({ ...sent, appointmentId })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.alreadySaved })
      expect(await storedId(sent.id)).toMatchObject({ appointmentId: null })
    })

    it('AC-11 · refuses the id of a note of another patient', async () => {
      // Arrange
      const owner = await ready()
      const other = await owner.addPatient('Pedro Reis')
      await owner.saveAnamnesis({ revision: 0, answers: {} }, other).expect(200)
      const sent = note()
      await owner.writeNote(sent).expect(201)

      // Act
      const response = await owner.writeNote(sent, other)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.alreadySaved })
      expect(await stored(owner)).toMatchObject([{ patientId: owner.patientId }])
    })

    it('AC-11 · refuses the id of a note of another account', async () => {
      // Arrange
      const owner = await ready()
      const other = await ready()
      const sent = note()
      await owner.writeNote(sent).expect(201)

      // Act
      const response = await other.writeNote(sent)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.alreadySaved })
      expect(await storedId(sent.id)).toMatchObject({ accountId: owner.accountId })
    })
  })

  describe('reading', () => {
    it('AC-13 · lists from the most recent session, whatever the order they were written in', async () => {
      // Arrange
      const owner = await ready()
      const sent = [note({ date: '2026-12-02' }), note({ date: '2026-12-09' }), note({ date: '2026-12-02', time: '15:00' })]
      for (const each of sent) await owner.writeNote(each).expect(201)

      // Act
      const response = await owner.progressNotes()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ total: 3, page: 1, size: 10 })
      expect(response.body.notes.map(({ id }: ProgressNote) => id)).toEqual([sent[1].id, sent[2].id, sent[0].id])
      expect(response.body.notes[0]).toEqual({ id: sent[1].id, sessionAt: '2026-12-09T17:00:00.000Z', text: TEXT, appointmentId: null, version: 1, correctedAt: null })
    })

    it('AC-14 · gives the page asked for', async () => {
      // Arrange
      const owner = await ready()
      const sent = ['03', '02', '01'].map((day) => note({ date: `2026-12-${day}` }))
      for (const each of sent) await owner.writeNote(each).expect(201)

      // Act
      const response = await owner.progressNotes(owner.patientId, { page: '2', size: '2' })

      // Assert
      expect(response.body).toMatchObject({ total: 3, page: 2, size: 2, notes: [{ id: sent[2].id }] })
    })

    it('AC-15 · a patient without notes has an empty list', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.progressNotes()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ notes: [], total: 0, page: 1, size: 10 })
    })

    it.each([
      [
        'rescheduled',
        (owner: Psychologist, id: string) =>
          owner.change(id, { date: daysAgo(-3), time: '10:00', durationMinutes: 50, type: 'session', notes: null, revision: 1, scope: 'this' }),
      ],
      ['cancelled', (owner: Psychologist, id: string) => owner.cancel(id, { scope: 'this' })],
    ])('AC-17 · the note stays as it is when its appointment is %s', async (_, act) => {
      // Arrange
      const owner = await ready()
      const appointmentId = await session(owner)
      const sent = note({ appointmentId })
      const written = await owner.writeNote(sent).expect(201)
      await act(owner, appointmentId).expect(200)

      // Act
      const response = await owner.progressNotes()

      // Assert
      expect(response.body.notes).toEqual([written.body])
    })
  })

  describe('access and secrecy', () => {
    type Route = readonly [method: 'get' | 'post', path: string]
    const routes: Route[] = [
      ['get', ''],
      ['post', ''],
      ['get', '/appointments'],
    ]

    /** One of the routes of the notes, with a valid body when it takes one. */
    function call([method, path]: Route, patientId: string, token?: string) {
      const sent = request(t.app.getHttpServer())[method](`/api/patients/${patientId}/progress-notes${path}`)
      if (token) void sent.set('Authorization', `Bearer ${token}`)
      return method === 'post' ? sent.send(note()) : sent
    }

    it.each(routes)("AC-19 · %s %s answers 404 for another account's patient", async (...route) => {
      // Arrange
      const owner = await ready()
      const other = await psychologist()

      // Act
      const response = await call(route, owner.patientId, memberToken(t, other, other))

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
      expect(await stored(owner)).toEqual([])
    })

    it.each(routes.flatMap((route) => [[...route, randomUUID()] as const, [...route, 'nao-e-um-id'] as const]))(
      'AC-19 · %s %s answers 404 for the id %s',
      async (method, path, id) => {
        // Arrange
        const owner = await psychologist()

        // Act
        const response = await call([method, path], id, memberToken(t, owner, owner))

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
      },
    )

    it.each(routes)('AC-20 · %s %s refuses another member of the account', async (...route) => {
      // Arrange
      const owner = await ready()
      await owner.writeNote(note()).expect(201)
      const colleague = await psychologist()

      // Act
      const response = await call(route, owner.patientId, memberToken(t, owner, colleague))

      // Assert
      expect(response.status).toBe(403)
      expect(response.body).toEqual({ message: PROGRESS_NOTE_MESSAGES.notYours })
      expect(await stored(owner)).toHaveLength(1)
    })

    it('AC-20 · another member does not learn that the appointment has a note', async () => {
      // Arrange
      const owner = await ready()
      const appointmentId = await session(owner)
      await owner.writeNote(note({ appointmentId })).expect(201)
      const colleague = await psychologist()

      // Act
      const response = await request(t.app.getHttpServer())
        .get(`/api/appointments/${appointmentId}`)
        .set('Authorization', `Bearer ${memberToken(t, owner, colleague)}`)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.progressNoteId).toBeNull()
    })

    it.each(routes)('AC-21 · %s %s answers 401 without an access token', async (...route) => {
      // Act
      const response = await call(route, randomUUID())

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it('AC-22 · no route deletes a note', async () => {
      // Arrange
      const owner = await ready()
      const sent = note()
      await owner.writeNote(sent).expect(201)

      // Act
      const response = await owner.deleteNote(sent.id)

      // Assert
      expect(response.status).toBe(404)
      expect(await storedId(sent.id)).toMatchObject({ text: TEXT })
    })

    it.each([
      ['a note', { text: 'Relato sigiloso' }, 201],
      ['an invalid note', { text: 'Relato sigiloso', time: 'sigiloso' }, 400],
      ['an appointment that cannot be linked', { text: 'Relato sigiloso', appointmentId: randomUUID() }, 400],
    ])('AC-23 · %s logs no text or name', async (_, changes, status) => {
      // Arrange
      const owner = await ready('Lucas Sigiloso')
      t.logger.lines.length = 0

      // Act
      const response = await owner.writeNote(note(changes))

      // Assert
      expect(response.status).toBe(status)
      expect(t.logger.lines.join('\n') + (status === 201 ? '' : response.text)).not.toMatch(/sigiloso/i)
      expect(response.headers['cache-control']).toBe('no-store')
    })

    it('AC-23 · an unexpected failure logs no text', async () => {
      // Arrange
      const owner = await ready()
      t.logger.lines.length = 0
      const create = jest.spyOn(t.prisma.progressNote, 'create').mockRejectedValue(new Error('Failed with "Relato sigiloso"'))

      // Act
      const response = await owner.writeNote(note({ text: 'Relato sigiloso' }))
      create.mockRestore()

      // Assert
      expect(response.status).toBe(500)
      expect(t.logger.lines).toHaveLength(1)
      expect(t.logger.lines.join('\n') + response.text).not.toContain('Relato sigiloso')
    })

    it.each([routes[0], routes[2]])('AC-23 · %s %s is not cached', async (...route) => {
      // Arrange
      const owner = await ready()

      // Act
      const response = await call(route, owner.patientId, memberToken(t, owner, owner))

      // Assert
      expect(response.status).toBe(200)
      expect(response.headers['cache-control']).toBe('no-store')
    })
  })
})
