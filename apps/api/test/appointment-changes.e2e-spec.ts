import { APPOINTMENT_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import request from 'supertest'
import { type Psychologist, scheduledIds, signedInPsychologist, storedAppointments } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const NO_ID = '00000000-0000-4000-8000-000000000000'
/** The first session of the tests, as the form sends it back unchanged. */
const FIRST = { date: '2026-12-16', time: '14:00', durationMinutes: 50, type: 'session', notes: null, revision: 1 }
const FOURTH = { ...FIRST, date: '2027-01-06' }

// SPEC-006 · Reschedule and cancel appointments (needs the database from docker-compose.yml)
describe('appointment changes', () => {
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

  function scheduled(owner: Psychologist, body: object = {}) {
    return scheduledIds(owner, { ...FIRST, ...body })
  }

  /** Ten sessions on Wednesdays at 14:00, from 2026-12-16; the 4th is on 2027-01-06. */
  function weeklySeries(owner: Psychologist) {
    return scheduled(owner, { repeat: { frequency: 'weekly', count: 10 } })
  }

  function stored(ids: string[]) {
    return storedAppointments(t, ids)
  }

  const starts = (rows: { startsAt: Date }[]) => rows.map((row) => row.startsAt.toISOString())

  describe('reschedule', () => {
    it('AC-1 · "this" moves only that appointment, which stays in the series', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      const before = await stored(ids)

      // Act
      const response = await owner.change(ids[0], { ...FIRST, date: '2026-12-17', time: '15:00', scope: 'this' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ changed: 1, appointment: { id: ids[0], start: '2026-12-17T18:00:00.000Z', end: '2026-12-17T18:50:00.000Z' } })
      const after = await stored(ids)
      expect(after[0]).toMatchObject({ startsAt: new Date('2026-12-17T18:00:00Z'), seriesId: before[0].seriesId })
      expect(after.slice(1)).toEqual(before.slice(1))
    })

    it('AC-2 · "following" moves the 4th to the 10th by the same difference', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      const before = starts(await stored(ids))

      // Act
      const response = await owner.change(ids[3], { ...FOURTH, date: '2027-01-07', time: '15:00', scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(7)
      const oneDayAndOneHour = 25 * 3_600_000
      expect(starts(await stored(ids))).toEqual(
        before.map((start, i) => (i < 3 ? start : new Date(Date.parse(start) + oneDayAndOneHour).toISOString())),
      )
    })

    it('AC-3 · "following" gives the 4th to the 10th the new duration, type and notes', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)

      // Act
      await owner.change(ids[3], { ...FOURTH, durationMinutes: 80, type: 'parent_guidance', notes: 'Com os pais', scope: 'following' })

      // Assert
      const rows = await stored(ids)
      expect(rows.map((r) => [r.durationMinutes, (r.endsAt.getTime() - r.startsAt.getTime()) / 60_000, r.type, r.notes])).toEqual([
        ...Array(3).fill([50, 50, 'session', null]),
        ...Array(7).fill([80, 80, 'parent_guidance', 'Com os pais']),
      ])
    })

    it('AC-3 · moving the following ones keeps what each session had and was not changed', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      await owner.change(ids[5], { ...FIRST, date: '2027-01-20', durationMinutes: 30, notes: 'Só desta sessão', scope: 'this' }).expect(200)

      // Act
      await owner.change(ids[3], { ...FOURTH, time: '15:00', scope: 'following' })

      // Assert
      const [row] = await stored([ids[5]])
      expect(row).toMatchObject({
        startsAt: new Date('2027-01-20T18:00:00Z'),
        endsAt: new Date('2027-01-20T18:30:00Z'),
        durationMinutes: 30,
        notes: 'Só desta sessão',
      })
    })

    it('AC-3 · "following" without any change from the opened one counts and changes only that one', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      await owner.change(ids[3], { ...FOURTH, durationMinutes: 80, scope: 'this' }).expect(200)

      // Act
      const response = await owner.change(ids[3], { ...FOURTH, durationMinutes: 80, revision: 2, scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(1)
      expect((await stored(ids)).map((r) => r.durationMinutes)).toEqual(ids.map((_, i) => (i === 3 ? 80 : 50)))
    })

    it('AC-4 · a clash answers 409 with the warning before anything changes', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      const [other] = await scheduled(owner, { date: '2027-01-14', time: '15:30' })
      const before = await stored(ids)

      // Act
      const response = await owner.change(ids[3], { ...FOURTH, date: '2027-01-07', time: '15:00', scope: 'following' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({
        message: APPOINTMENT_MESSAGES.overlap,
        conflicts: [
          {
            start: '2027-01-14T18:00:00.000Z',
            appointment: { id: other, start: '2027-01-14T18:30:00.000Z', end: '2027-01-14T19:20:00.000Z', patientName: 'Maria Oliveira' },
          },
        ],
      })
      expect(await stored(ids)).toEqual(before)
    })

    it('AC-4 · allowOverlap saves the clashing change', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await scheduled(owner, { date: '2026-12-17' })

      // Act
      const response = await owner.change(id, { ...FIRST, date: '2026-12-17', scope: 'this', allowOverlap: true })

      // Assert
      expect(response.status).toBe(200)
      expect(starts(await stored([id]))).toEqual(['2026-12-17T17:00:00.000Z'])
    })

    it('AC-4 · the appointments being moved do not clash with their own old times', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await scheduled(owner, { repeat: { frequency: 'daily', count: 5 } })

      // Act
      const response = await owner.change(ids[0], { ...FIRST, date: '2026-12-17', scope: 'following' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.changed).toBe(5)
    })

    it('AC-4 · changing only the notes of an appointment that already overlaps does not warn again', async () => {
      // Arrange
      const owner = await psychologist()
      await scheduled(owner)
      const [id] = await scheduled(owner, { allowOverlap: true })

      // Act
      const response = await owner.change(id, { ...FIRST, notes: 'Sala 2', scope: 'this' })

      // Assert
      expect(response.status).toBe(200)
    })
  })

  // #44: a form left open while the appointment is changed in another tab or device
  describe('outdated form', () => {
    it('#44 · a form opened before another change answers 409 and moves nothing, the following ones included', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      await owner.change(ids[3], { ...FOURTH, time: '15:00', scope: 'this' }).expect(200)
      const before = await stored(ids)

      // Act
      const response = await owner.change(ids[3], { ...FOURTH, notes: 'Trazer desenho', scope: 'following' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: APPOINTMENT_MESSAGES.outdated })
      expect(await stored(ids)).toEqual(before)
    })

    it('#44 · a session moved along with an earlier one is out of date too', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      await owner.change(ids[0], { ...FIRST, time: '15:00', scope: 'following' }).expect(200)

      // Act
      const response = await owner.change(ids[3], { ...FOURTH, notes: 'Trazer desenho', scope: 'this' })

      // Assert
      expect(response.status).toBe(409)
    })

    it('#44 · the revision of the current appointment saves the change', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await owner.change(id, { ...FIRST, time: '15:00', scope: 'this' }).expect(200)
      const { body } = await owner.get(id)

      // Act
      const response = await owner.change(id, { ...FIRST, time: '16:00', revision: body.revision, scope: 'this' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.appointment).toMatchObject({ start: '2026-12-16T19:00:00.000Z', revision: 3 })
    })

    it('#44 · of two changes at the same moment, only one is applied', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)

      // Act
      const answers = await Promise.all(['15:00', '16:00'].map((time) => owner.change(id, { ...FIRST, time, scope: 'this' })))

      // Assert
      expect(answers.map((a) => a.status).sort((a, b) => a - b)).toEqual([200, 409])
      const applied = answers.find((a) => a.status === 200)!
      expect(starts(await stored([id]))).toEqual([applied.body.appointment.start])
      expect(answers.find((a) => a.status === 409)!.body).toEqual({ message: APPOINTMENT_MESSAGES.outdated })
    })

    it('#44 · a following session moved while the series is being changed keeps its new time', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      const moved = { startsAt: new Date('2027-02-03T19:00:00Z'), endsAt: new Date('2027-02-03T19:50:00Z') }
      let change!: Promise<{ status: number; body: { changed: number } }>

      // Act: the 8th is held by the other change while this one reads the series and waits to write it
      await t.prisma.$transaction(async (tx) => {
        await tx.appointment.update({ where: { id: ids[7] }, data: { ...moved, revision: { increment: 1 } } })
        change = owner.change(ids[3], { ...FOURTH, notes: 'Trazer desenho', scope: 'following' }).then((response) => response)
        await new Promise((resolve) => setTimeout(resolve, 700))
      })
      const response = await change

      // Assert
      expect(response).toMatchObject({ status: 200, body: { changed: 7 } })
      expect((await stored([ids[7]]))[0]).toMatchObject({ ...moved, notes: 'Trazer desenho' })
    })

    it.each(['a payment', 'saving without any change'])('#44 · %s does not put an open form out of date', async (which) => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner, { fee: '180.00' })
      await (which === 'a payment' ? owner.pay(id, { paidOn: '2026-12-16' }) : owner.change(id, { ...FIRST, scope: 'this' })).expect(200)

      // Act
      const response = await owner.change(id, { ...FIRST, time: '15:00', scope: 'this' })

      // Assert
      expect(response.status).toBe(200)
    })

    it('#44 · one changed and then cancelled meanwhile answers that it was cancelled', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await owner.change(id, { ...FIRST, time: '15:00', scope: 'this' }).expect(200)
      await owner.cancel(id, { scope: 'this' }).expect(200)

      // Act
      const response = await owner.change(id, { ...FIRST, time: '16:00', scope: 'this' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: APPOINTMENT_MESSAGES.alreadyCancelled })
    })
  })

  describe('cancel', () => {
    it('AC-5 · "this" cancels one appointment, with the moment, and deletes nothing', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      const before = Date.now()

      // Act
      const response = await owner.cancel(ids[3], { scope: 'this' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ changed: 1, appointment: { id: ids[3], status: 'cancelled' } })
      const rows = await stored(ids)
      expect(rows.map((r) => r.status)).toEqual(ids.map((_, i) => (i === 3 ? 'cancelled' : 'scheduled')))
      expect(rows[3].cancelledAt!.getTime()).toBeGreaterThanOrEqual(before)
    })

    it('AC-5 · "following" cancels the 4th to the 10th, which stay in the schedule', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)

      // Act
      const response = await owner.cancel(ids[3], { scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(7)
      const list = await owner.list({ from: '2026-12-30', to: '2027-01-06' })
      expect(list.body.appointments.map((a: { status: string }) => a.status)).toEqual(['scheduled', 'cancelled'])
    })

    it('AC-6 · a cancelled appointment never clashes', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await owner.cancel(id, { scope: 'this' }).expect(200)

      // Act
      const response = await owner.schedule(FIRST)

      // Assert
      expect(response.status).toBe(201)
    })

    it.each(['change', 'cancel'] as const)('AC-7 · a cancelled appointment refuses a %s with 409', async (action) => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await owner.cancel(id, { scope: 'this' }).expect(200)
      const before = await stored([id])

      // Act
      const response = await owner[action](id, { ...FIRST, time: '16:00', scope: 'this' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: 'Este atendimento foi cancelado e não pode ser alterado.' })
      expect(await stored([id])).toEqual(before)
    })

    it('AC-7 · of two cancellations at the same moment, only one is applied', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)

      // Act
      const answers = await Promise.all([owner.cancel(id, { scope: 'this' }), owner.cancel(id, { scope: 'this' })])

      // Assert
      expect(answers.map((a) => a.status).sort((a, b) => a - b)).toEqual([200, 409])
    })

    it.each(['change', 'cancel'] as const)('AC-8 · a %s of the following ones leaves the cancelled as they were', async (action) => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      await owner.cancel(ids[5], { scope: 'this' }).expect(200)
      const before = await stored([ids[5]])

      // Act
      const response = await owner[action](ids[3], { ...FOURTH, time: '16:00', scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(6)
      expect(await stored([ids[5]])).toEqual(before)
    })
  })

  describe('errors and access', () => {
    const cases = (['change', 'cancel'] as const).flatMap((action) =>
      ['another account', 'an id that does not exist', 'an invalid id'].map((which) => [action, which] as const),
    )

    it.each(cases)('AC-9 · a %s of %s answers 404 and changes nothing', async (action, which) => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      const theirs = await scheduled(other)
      const before = await stored(theirs)
      const id = which === 'an invalid id' ? 'nao-e-um-id' : which === 'an id that does not exist' ? NO_ID : theirs[0]

      // Act
      const response = await owner[action](id, { ...FIRST, time: '16:00', scope: 'following' })

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: APPOINTMENT_MESSAGES.notFound })
      expect(await stored(theirs)).toEqual(before)
    })

    it('AC-10 · a change with invalid fields answers 400 with each message and changes nothing', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await scheduled(owner)
      const before = await stored(ids)

      // Act
      const response = await owner.change(ids[0], { date: '2026-02-30', time: '25:00', durationMinutes: 5, type: 'lecture', notes: 'a'.repeat(2001), scope: 'all' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({
        date: APPOINTMENT_MESSAGES.date,
        time: APPOINTMENT_MESSAGES.time,
        durationMinutes: APPOINTMENT_MESSAGES.duration,
        type: APPOINTMENT_MESSAGES.type,
        notes: APPOINTMENT_MESSAGES.notes,
        scope: 'Escolha se a mudança vale para este ou para os seguintes.',
        revision: APPOINTMENT_MESSAGES.revision,
      })
      expect(await stored(ids)).toEqual(before)
    })

    it.each([[undefined], [{}], [{ scope: 'all' }]])('AC-10 · a cancellation with the body %o answers 400 and changes nothing', async (body?: object) => {
      // Arrange
      const owner = await psychologist()
      const ids = await scheduled(owner)

      // Act
      const response = await owner.cancel(ids[0], body)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ scope: APPOINTMENT_MESSAGES.scope })
      expect((await stored(ids))[0].status).toBe('scheduled')
    })

    it.each(['change', 'cancel'] as const)('AC-11 · a %s of "following" outside a series applies to that one only', async (action) => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      const [later] = await scheduled(owner, { date: '2026-12-23' })
      const before = await stored([later])

      // Act
      const response = await owner[action](id, { ...FIRST, time: '16:00', scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(1)
      expect(await stored([later])).toEqual(before)
    })

    it('AC-12 · ignores an account, a series, a patient and a status sent in a change', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      const [id] = await scheduled(owner)

      // Act
      await owner
        .change(id, { ...FIRST, time: '16:00', scope: 'this', accountId: other.accountId, seriesId: NO_ID, patientId: other.patientId, status: 'cancelled' })
        .expect(200)

      // Assert
      const [row] = await stored([id])
      expect(row).toMatchObject({ accountId: owner.accountId, seriesId: null, patientId: owner.patientId, status: 'scheduled' })
    })

    it.each([
      ['put', `/api/appointments/${NO_ID}`],
      ['post', `/api/appointments/${NO_ID}/cancel`],
    ] as const)('AC-13 · answers 401 to %s %s without an access token', async (method, path) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](path).send({})

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    describe('AC-15 · personal data in answers and logs', () => {
      const notes = 'Relato sigiloso da sessão'
      let owner: Psychologist
      let id: string

      beforeEach(async () => {
        owner = await psychologist('Lucas Sigiloso')
        ;[id] = await scheduled(owner, { notes })
        await scheduled(owner, { date: '2026-12-17', notes })
        t.logger.lines.length = 0
      })

      it('AC-15 · a clash names the patient only in the warning, and never the notes', async () => {
        // Act
        const answer = await owner.change(id, { ...FIRST, date: '2026-12-17', notes, scope: 'this' })

        // Assert
        expect(answer.status).toBe(409)
        expect(t.logger.lines.join('\n')).not.toContain('Lucas Sigiloso')
        expect(t.logger.lines.join('\n') + JSON.stringify(answer.body)).not.toContain(notes)
      })

      it.each([
        ['invalid fields', 400],
        ['another account', 404],
        ['a cancelled appointment', 409],
      ])('AC-15 · the error of %s carries no name or notes', async (which, status) => {
        // Arrange
        const actor = which === 'another account' ? await psychologist() : owner
        if (which === 'a cancelled appointment') await owner.cancel(id, { scope: 'this' }).expect(200)
        t.logger.lines.length = 0

        // Act
        const answer = await actor.change(id, { ...FIRST, time: which === 'invalid fields' ? '99:00' : '16:00', notes, scope: 'this' })

        // Assert
        const seen = t.logger.lines.join('\n') + JSON.stringify(answer.body)
        expect(answer.status).toBe(status)
        expect(seen).not.toContain('Lucas Sigiloso')
        expect(seen).not.toContain(notes)
      })
    })
  })
})
