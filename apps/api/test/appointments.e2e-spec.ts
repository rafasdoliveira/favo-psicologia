import { APPOINTMENT_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { memberToken, type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const NO_ID = '00000000-0000-4000-8000-000000000000'

// SPEC-005 · Schedule appointments and see the schedule (needs the database from docker-compose.yml)
describe('appointments', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  function http() {
    return request(t.app.getHttpServer())
  }

  function psychologist(patientName?: string) {
    return signedInPsychologist(t, created, patientName)
  }

  async function scheduled(owner: Psychologist, body: object) {
    const response = await owner.schedule(body)
    if (response.status !== 201) throw new Error(`schedule answered ${response.status}`)
    return response.body.appointments as { id: string; start: string }[]
  }

  function stored(accountId: string) {
    return t.prisma.appointment.findMany({ where: { accountId }, orderBy: { startsAt: 'asc' } })
  }

  describe('schedule', () => {
    it('AC-1 · stores one appointment at 14:00 in Brasília with 50 minutes, type session and status scheduled', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:00' })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body.appointments).toEqual([
        expect.objectContaining({ patientName: 'Maria Oliveira', start: '2026-12-16T17:00:00.000Z', end: '2026-12-16T17:50:00.000Z' }),
      ])
      const [appointment] = await stored(owner.accountId)
      expect(appointment).toMatchObject({
        patientId: owner.patientId,
        startsAt: new Date('2026-12-16T17:00:00Z'),
        durationMinutes: 50,
        type: 'session',
        status: 'scheduled',
        seriesId: null,
      })
    })

    it('AC-3 · stores a weekly series of 10 sessions, one week apart at 14:00 in Brasília', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:00', repeat: { frequency: 'weekly', count: 10 } })

      // Assert
      expect(response.status).toBe(201)
      const appointments = await stored(owner.accountId)
      expect(appointments).toHaveLength(10)
      expect(new Set(appointments.map((a) => a.seriesId)).size).toBe(1)
      expect(appointments[0].seriesId).not.toBeNull()
      expect([appointments[0].startsAt, appointments[9].startsAt]).toEqual([
        new Date('2026-12-16T17:00:00Z'),
        new Date('2027-02-17T17:00:00Z'),
      ])
    })

    it('AC-4 · a monthly series falls on the last day of shorter months', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      await owner.schedule({ date: '2027-01-31', time: '09:00', repeat: { frequency: 'monthly', count: 4 } })

      // Assert
      const starts = (await stored(owner.accountId)).map((a) => a.startsAt.toISOString().slice(0, 10))
      expect(starts).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
    })

    it('AC-5 · a series every two weeks includes its end date', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      await owner.schedule({ date: '2026-12-16', time: '14:00', repeat: { frequency: 'biweekly', until: '2027-01-13' } })

      // Assert
      expect(await stored(owner.accountId)).toHaveLength(3)
    })

    it.each([
      [{ frequency: 'weekly', count: 105 }, 'repeat.count', APPOINTMENT_MESSAGES.count],
      [{ frequency: 'weekly', until: '2027-12-17' }, 'repeat.until', APPOINTMENT_MESSAGES.until],
      [{ frequency: 'daily', until: '2027-06-01' }, 'repeat.until', APPOINTMENT_MESSAGES.count],
    ])('AC-6 · refuses the series %o with 400 and creates nothing', async (repeat, field, message) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:00', repeat })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ [field]: message })
      expect(await stored(owner.accountId)).toEqual([])
    })
  })

  describe('clashes', () => {
    it('AC-7 · answers 409 with the clashing appointment and creates nothing', async () => {
      // Arrange
      const owner = await psychologist()
      const [existing] = await scheduled(owner, { date: '2026-12-16', time: '14:00' })

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:30' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({
        message: APPOINTMENT_MESSAGES.overlap,
        conflicts: [
          {
            start: '2026-12-16T17:30:00.000Z',
            appointment: { id: existing.id, start: '2026-12-16T17:00:00.000Z', end: '2026-12-16T17:50:00.000Z', patientName: 'Maria Oliveira' },
          },
        ],
      })
      expect(await stored(owner.accountId)).toHaveLength(1)
    })

    it('AC-8 · creates the clashing appointment with allowOverlap', async () => {
      // Arrange
      const owner = await psychologist()
      await scheduled(owner, { date: '2026-12-16', time: '14:00' })

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:30', allowOverlap: true })

      // Assert
      expect(response.status).toBe(201)
      expect(await stored(owner.accountId)).toHaveLength(2)
    })

    it('AC-10 · lists only the sessions of a series that clash', async () => {
      // Arrange
      const owner = await psychologist()
      await scheduled(owner, { date: '2026-12-23', time: '14:00' })
      await scheduled(owner, { date: '2027-01-06', time: '14:20' })

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:00', repeat: { frequency: 'weekly', count: 10 } })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.conflicts.map((c: { start: string }) => c.start)).toEqual([
        '2026-12-23T17:00:00.000Z',
        '2027-01-06T17:00:00.000Z',
      ])
    })

    it('AC-10 · "Agendar mesmo assim" creates every session of the series', async () => {
      // Arrange
      const owner = await psychologist()
      await scheduled(owner, { date: '2026-12-23', time: '14:00' })

      // Act
      const response = await owner.schedule({
        date: '2026-12-16',
        time: '14:00',
        repeat: { frequency: 'weekly', count: 10 },
        allowOverlap: true,
      })

      // Assert
      expect(response.body.appointments).toHaveLength(10)
    })

    it('AC-11 · an appointment that starts when another ends does not clash', async () => {
      // Arrange
      const owner = await psychologist()
      await scheduled(owner, { date: '2026-12-16', time: '14:00' })

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:50' })

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-11 · another psychologist\'s appointment never clashes', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      await scheduled(other, { date: '2026-12-16', time: '14:00' })

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:00' })

      // Assert
      expect(response.status).toBe(201)
    })
  })

  describe('list', () => {
    it('AC-12 · lists the appointments of the period by start, with the patient name and the type', async () => {
      // Arrange
      const owner = await psychologist()
      await scheduled(owner, { date: '2026-12-17', time: '09:00', type: 'parent_guidance' })
      await scheduled(owner, { date: '2026-12-16', time: '14:00' })
      await scheduled(owner, { date: '2026-12-21', time: '14:00' })

      // Act
      const response = await owner.list({ from: '2026-12-14', to: '2026-12-20' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.appointments.map((a: { start: string; type: string; patientName: string }) => [a.start, a.type, a.patientName])).toEqual([
        ['2026-12-16T17:00:00.000Z', 'session', 'Maria Oliveira'],
        ['2026-12-17T12:00:00.000Z', 'parent_guidance', 'Maria Oliveira'],
      ])
      expect(response.body.appointments[0]).not.toHaveProperty('notes')
    })

    it('SPEC-023 AC-29 · says which sessions need a note: not the cancelled, the missed nor the ones with a note', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
      const ids: string[] = []
      for (const time of ['08:00', '09:00', '10:00', '11:00']) {
        ids.push((await owner.schedule({ date: '2026-10-14', time }).expect(201)).body.appointments[0].id)
      }
      await owner.cancel(ids[1], { scope: 'this' }).expect(200)
      await owner.as('put', `/api/appointments/${ids[2]}/missed`).send({ notified: true, charge: false }).expect(200)
      await owner.writeNote({ id: randomUUID(), date: '2026-10-14', time: '11:00', text: 'Texto inventado', appointmentId: ids[3] }).expect(201)

      // Act
      const response = await owner.list({ from: '2026-10-14', to: '2026-10-14' })

      // Assert
      expect(response.body.appointments.map((a: { needsNote: boolean }) => a.needsNote)).toEqual([true, false, false, false])
      expect(response.text).not.toMatch(/progressNote|Texto inventado/)
    })

    it.each(['without', 'with'])('SPEC-023 AC-29 · another member is not told about the notes of a record that is not hers (%s a note)', async (which) => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
      const appointmentId = (await owner.schedule({ date: '2026-10-14', time: '08:00' }).expect(201)).body.appointments[0].id
      if (which === 'with') await owner.writeNote({ id: randomUUID(), date: '2026-10-14', time: '08:00', text: 'Texto inventado', appointmentId }).expect(201)

      // Act
      const response = await request(t.app.getHttpServer())
        .get('/api/appointments')
        .query({ from: '2026-10-14', to: '2026-10-14' })
        .set('Authorization', `Bearer ${memberToken(t, owner, colleague)}`)

      // Assert
      expect(response.body.appointments).toMatchObject([{ id: appointmentId, needsNote: false }])
    })

    it('SPEC-023 AC-29 · nor of a care she started without an anamnesis', async () => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      const appointmentId = (await owner.schedule({ date: '2026-10-14', time: '08:00' }).expect(201)).body.appointments[0].id
      await t.prisma.careRecord.create({ data: { accountId: owner.accountId, patientId: owner.patientId, psychologistId: owner.userId } })

      // Act
      const response = await request(t.app.getHttpServer())
        .get('/api/appointments')
        .query({ from: '2026-10-14', to: '2026-10-14' })
        .set('Authorization', `Bearer ${memberToken(t, owner, colleague)}`)

      // Assert
      expect(response.body.appointments).toMatchObject([{ id: appointmentId, needsNote: false }])
    })

    it('AC-14 · filters by patient', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await owner.addPatient('Pedro Reis')
      await scheduled(owner, { date: '2026-12-16', time: '14:00' })
      await scheduled(owner, { patientId: other, date: '2026-12-16', time: '16:00' })

      // Act
      const response = await owner.list({ from: '2026-12-14', to: '2026-12-20', patientId: other })

      // Assert
      expect(response.body.appointments.map((a: { patientName: string }) => a.patientName)).toEqual(['Pedro Reis'])
    })

    it('AC-16 · the days of the period are Brasília days: 23:30 in Brasília belongs to its own day', async () => {
      // Arrange
      const owner = await psychologist()
      await scheduled(owner, { date: '2026-12-16', time: '23:30' })

      // Act
      const response = await owner.list({ from: '2026-12-16', to: '2026-12-16' })

      // Assert
      expect(response.body.appointments.map((a: { start: string }) => a.start)).toEqual(['2026-12-17T02:30:00.000Z'])
    })

    it.each([
      [{ from: '2026-12-01', to: '2027-01-12' }, 'to', APPOINTMENT_MESSAGES.period],
      [{ from: '2026-12-10', to: '2026-12-09' }, 'to', APPOINTMENT_MESSAGES.period],
      [{ from: '2026-02-30', to: '2026-12-09' }, 'from', APPOINTMENT_MESSAGES.date],
    ])('AC-17 · refuses the period %o with 400', async (query, field, message) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.list(query)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ [field]: message })
    })
  })

  describe('errors and access', () => {
    it('AC-18 · answers 400 with the message of each invalid field and creates nothing', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.schedule({ date: '2026-02-30', time: '25:00', durationMinutes: 5, type: 'lecture', notes: 'a'.repeat(2001) })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({
        date: APPOINTMENT_MESSAGES.date,
        time: APPOINTMENT_MESSAGES.time,
        durationMinutes: APPOINTMENT_MESSAGES.duration,
        type: APPOINTMENT_MESSAGES.type,
        notes: APPOINTMENT_MESSAGES.notes,
      })
      expect(await stored(owner.accountId)).toEqual([])
    })

    it.each([[undefined], [5]])('AC-18 · answers 400 to a series with the date %s', async (date) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.schedule({ date, time: '14:00', repeat: { frequency: 'weekly', until: '2027-01-13' } })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ date: APPOINTMENT_MESSAGES.date })
    })

    it('AC-19 · refuses an inactive patient', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.deactivate(owner.patientId).expect(200)

      // Act
      const response = await owner.schedule({ date: '2026-12-16', time: '14:00' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ patientId: APPOINTMENT_MESSAGES.patient })
      expect(await stored(owner.accountId)).toEqual([])
    })

    it.each([['another account\'s patient'], ['an id that does not exist'], ['an invalid id']])(
      'AC-19 · refuses %s',
      async (which) => {
        // Arrange
        const owner = await psychologist()
        const other = await psychologist()
        const patientId = which === 'an invalid id' ? 'nao-e-um-id' : which === 'an id that does not exist' ? NO_ID : other.patientId

        // Act
        const response = await owner.schedule({ patientId, date: '2026-12-16', time: '14:00' })

        // Assert
        expect(response.status).toBe(400)
        expect(response.body.fields).toEqual({ patientId: APPOINTMENT_MESSAGES.patient })
      },
    )

    it('AC-20 · reads one appointment of the account with its notes', async () => {
      // Arrange
      const owner = await psychologist()
      const [appointment] = await scheduled(owner, { date: '2026-12-16', time: '14:00', notes: 'Primeira sessão' })

      // Act
      const response = await owner.get(appointment.id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id: appointment.id, patientName: 'Maria Oliveira', notes: 'Primeira sessão' })
    })

    it.each([['another account'], ['an id that does not exist'], ['an invalid id']])(
      'AC-20 · answers 404 to an appointment of %s',
      async (which) => {
        // Arrange
        const owner = await psychologist()
        const other = await psychologist()
        const [theirs] = await scheduled(other, { date: '2026-12-16', time: '14:00' })
        const id = which === 'an invalid id' ? 'nao-e-um-id' : which === 'an id that does not exist' ? NO_ID : theirs.id

        // Act
        const response = await owner.get(id)

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: APPOINTMENT_MESSAGES.notFound })
      },
    )

    it('AC-20 · the list never includes another account\'s appointments, even with their patient id', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      await scheduled(other, { date: '2026-12-16', time: '14:00' })

      // Act
      const response = await owner.list({ from: '2026-12-14', to: '2026-12-20', patientId: other.patientId })

      // Assert
      expect(response.body).toEqual({ appointments: [] })
    })

    it.each([
      ['GET', '/api/appointments?from=2026-12-14&to=2026-12-20'],
      ['POST', '/api/appointments'],
      ['GET', `/api/appointments/${NO_ID}`],
    ])('AC-21 · answers 401 to %s %s without an access token', async (method, path) => {
      // Act
      const response = await http()[method.toLowerCase() as 'get'](path).send({})

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it('AC-22 · ignores an account id, a series id and a status sent in the body', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()

      // Act
      await owner.schedule({ date: '2026-12-16', time: '14:00', accountId: other.accountId, seriesId: NO_ID, status: 'cancelled' })

      // Assert
      const [appointment] = await stored(owner.accountId)
      expect(appointment).toMatchObject({ seriesId: null, status: 'scheduled' })
      expect(await stored(other.accountId)).toEqual([])
    })

    describe('AC-24 · personal data in answers and logs', () => {
      const notes = 'Relato sigiloso da sessão'
      let owner: Psychologist
      let existingId: string

      beforeEach(async () => {
        owner = await psychologist('Lucas Sigiloso')
        ;[{ id: existingId }] = await scheduled(owner, { date: '2026-12-16', time: '14:00', notes })
        t.logger.lines.length = 0
      })

      function leaked(answer: { body: unknown }) {
        return { logs: t.logger.lines.join('\n'), body: JSON.stringify(answer.body) }
      }

      it('AC-24 · a clash names the patient only in the warning, and never the notes', async () => {
        // Act
        const answer = await owner.schedule({ date: '2026-12-16', time: '14:00', notes })

        // Assert
        const { logs, body } = leaked(answer)
        expect(answer.status).toBe(409)
        expect(logs).not.toContain('Lucas Sigiloso')
        expect(logs + body).not.toContain(notes)
      })

      it('AC-24 · an inactive patient carries no name or notes', async () => {
        // Arrange
        await owner.deactivate(owner.patientId).expect(200)
        t.logger.lines.length = 0

        // Act
        const answer = await owner.schedule({ date: '2026-12-17', time: '14:00', notes })

        // Assert
        const { logs, body } = leaked(answer)
        expect(answer.status).toBe(400)
        expect(logs + body).not.toContain('Lucas Sigiloso')
        expect(logs + body).not.toContain(notes)
      })

      it('AC-24 · invalid fields carry no notes', async () => {
        // Act
        const answer = await owner.schedule({ date: '2026-12-17', time: '99:00', notes })

        // Assert
        const { logs, body } = leaked(answer)
        expect(answer.status).toBe(400)
        expect(logs + body).not.toContain(notes)
      })

      it('AC-24 · a read by another account carries no name or notes', async () => {
        // Arrange
        const intruder = await psychologist()
        t.logger.lines.length = 0

        // Act
        const answer = await intruder.get(existingId)

        // Assert
        const { logs, body } = leaked(answer)
        expect(answer.status).toBe(404)
        expect(logs + body).not.toContain('Lucas Sigiloso')
        expect(logs + body).not.toContain(notes)
      })
    })
  })
})
