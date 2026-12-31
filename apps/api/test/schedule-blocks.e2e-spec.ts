import { addDays, APPOINTMENT_MESSAGES, BLOCK_MESSAGES, DEFAULT_SCHEDULE_SETTINGS, formatDateBr, SCHEDULE_SETTINGS_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { MailQueue } from '../src/mail/mail-queue.service'
import { bornYearsAgo, registerMinor, registerPatient } from './support/minors'
import { platformAdmin } from './support/platform-admin'
import { type Psychologist, scheduledIds, signedInPsychologist, storedAppointments } from './support/psychologist'
import { createTestApp, deleteUsers, fakeEmail, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
const [DAY, NEXT_DAY, WEEK_LATER] = [addDays(TODAY, 10), addDays(TODAY, 11), addDays(TODAY, 17)]
const VACATION = { reason: 'vacation', from: DAY, to: NEXT_DAY, startTime: null, endTime: null, weekly: false }
const NOON = { ...VACATION, reason: 'personal', to: DAY, startTime: '12:00', endTime: '13:00' }
const REMINDERS = DEFAULT_SCHEDULE_SETTINGS.reminders

// SPEC-030 · Set the working hours and block the schedule (needs the database from docker-compose.yml)
describe('working hours and blocks', () => {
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

  const block = (owner: Psychologist, body: object = {}) => owner.as('post', '/api/schedule-blocks').send({ ...VACATION, sessions: null, ...body })
  const preview = (owner: Psychologist, body: object = {}) => owner.as('post', '/api/schedule-blocks/preview').send({ ...VACATION, ...body })
  const blocks = (owner: Psychologist, from = DAY, to = WEEK_LATER) => owner.as('get', '/api/schedule-blocks').query({ from, to })
  const unblock = (owner: Psychologist, id: string) => owner.as('delete', `/api/schedule-blocks/${id}`)
  const saveSettings = (owner: Psychologist, body: object) => owner.as('put', '/api/schedule-settings').send(body)
  const blocked = (...days: string[]) => ({ message: APPOINTMENT_MESSAGES.blocked(days), blocked: days })

  describe('working hours', () => {
    it('AC-1 · an account that never set them has none', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.as('get', '/api/schedule-settings')

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...DEFAULT_SCHEDULE_SETTINGS, professionalName: 'Ana Souza', remindersAvailable: false })
    })

    it('AC-1 · saves the days and their hours', async () => {
      // Arrange
      const owner = await psychologist()
      const settings = { workingHours: [{ weekday: 1, start: '08:00', end: '18:00' }, { weekday: 4, start: '08:00', end: '12:00' }], reminders: REMINDERS }

      // Act
      const response = await saveSettings(owner, settings)

      // Assert
      expect(response.status).toBe(200)
      expect((await owner.as('get', '/api/schedule-settings')).body).toEqual({ ...settings, professionalName: 'Ana Souza', remindersAvailable: false })
    })

    it('AC-2 · refuses an end before the start and saves nothing', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await saveSettings(owner, { workingHours: [{ weekday: 1, start: '18:00', end: '08:00' }], reminders: REMINDERS })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ 'workingHours.0.end': SCHEDULE_SETTINGS_MESSAGES.end })
      expect((await owner.as('get', '/api/schedule-settings')).body.workingHours).toEqual([])
    })

    it('AC-3 · schedules outside of the hours without asking', async () => {
      // Arrange
      const owner = await psychologist()
      await saveSettings(owner, { workingHours: [{ weekday: 1, start: '08:00', end: '08:30' }], reminders: REMINDERS }).expect(200)

      // Act
      const response = await owner.schedule({ date: DAY, time: '22:00' })

      // Assert
      expect(response.status).toBe(201)
    })
  })

  describe('blocking', () => {
    it('AC-7 · lists the sessions still to come inside the block', async () => {
      // Arrange
      const owner = await psychologist('Beatriz Sampaio')
      const [first] = await scheduledIds(owner, { date: DAY, time: '09:00' })
      const [second] = await scheduledIds(owner, { date: NEXT_DAY, time: '10:00' })
      const [cancelled] = await scheduledIds(owner, { date: DAY, time: '15:00' })
      await owner.cancel(cancelled, { scope: 'this' }).expect(200)
      await scheduledIds(owner, { date: addDays(NEXT_DAY, 1), time: '09:00' })

      // Act
      const response = await preview(owner)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        sessions: [
          { id: first, patientName: 'Beatriz Sampaio', start: `${DAY}T12:00:00.000Z`, receiptIssued: false },
          { id: second, patientName: 'Beatriz Sampaio', start: `${NEXT_DAY}T13:00:00.000Z`, receiptIssued: false },
        ],
      })
    })

    it('AC-7 · leaves out the sessions that already started', async () => {
      // Arrange
      const owner = await psychologist()
      await scheduledIds(owner, { date: addDays(TODAY, -1), time: '09:00' })

      // Act
      const response = await preview(owner, { from: addDays(TODAY, -1) })

      // Assert
      expect(response.body).toEqual({ sessions: [] })
    })

    it('AC-7 · blocks at once a period without sessions', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await block(owner)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ block: { id: expect.any(String) as string, ...VACATION }, sessions: 0 })
    })

    it('AC-8 · blocks and cancels the sessions of the period', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = [...(await scheduledIds(owner, { date: DAY, time: '09:00' })), ...(await scheduledIds(owner, { date: NEXT_DAY, time: '09:00' }))]
      const [outside] = await scheduledIds(owner, { date: WEEK_LATER, time: '09:00' })

      // Act
      const response = await block(owner, { sessions: { action: 'cancel', ids } })

      // Assert
      expect(response.body.sessions).toBe(2)
      const stored = await storedAppointments(t, [...ids, outside])
      expect(stored.map((appointment) => appointment.status)).toEqual(['cancelled', 'cancelled', 'scheduled'])
      expect(stored[0].cancelledAt).toBeInstanceOf(Date)
    })

    it('AC-9 · blocks and keeps the sessions of the period', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await scheduledIds(owner, { date: DAY, time: '09:00' })

      // Act
      const response = await block(owner, { sessions: { action: 'keep', ids } })

      // Assert
      expect(response.body.sessions).toBe(1)
      expect((await storedAppointments(t, ids))[0].status).toBe('scheduled')
      expect((await blocks(owner)).body.blocks).toHaveLength(1)
    })

    it.each([
      ['without a decision', null],
      ['with the ones of before', []],
    ])('AC-10 · refuses, saving nothing, when a session was scheduled meanwhile: %s', async (_when, seen) => {
      // Arrange
      const owner = await psychologist()
      const before = seen ? await scheduledIds(owner, { date: DAY, time: '09:00' }) : null
      const [added] = await scheduledIds(owner, { date: DAY, time: '11:00' })

      // Act
      const response = await block(owner, { sessions: before && { action: 'cancel', ids: before } })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.message).toBe(BLOCK_MESSAGES.sessionsChanged)
      expect((response.body.sessions as { id: string }[]).map((session) => session.id)).toEqual([...(before ?? []), added])
      expect((await blocks(owner)).body.blocks).toEqual([])
      expect((await storedAppointments(t, [added]))[0].status).toBe('scheduled')
    })

    it('AC-11 · refuses a period that ends before it starts', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await block(owner, { to: addDays(DAY, -1) })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ to: BLOCK_MESSAGES.toBeforeFrom })
      expect((await blocks(owner)).body.blocks).toEqual([])
    })
  })

  describe('notice of the cancellation', () => {
    async function cancelAll(owner: Psychologist) {
      const { sessions } = (await preview(owner).expect(200)).body as { sessions: { id: string }[] }
      const response = await block(owner, { sessions: { action: 'cancel', ids: sessions.map((session) => session.id) } })
      await t.app.get(MailQueue).whenIdle()
      return response
    }

    it('AC-12 · sends one e-mail with every session cancelled of the patient', async () => {
      // Arrange
      const owner = await psychologist()
      const email = fakeEmail()
      const patientId = await registerPatient(owner, { email })
      await scheduledIds(owner, { patientId, date: DAY, time: '09:00' })
      await scheduledIds(owner, { patientId, date: NEXT_DAY, time: '10:30' })

      // Act
      await cancelAll(owner)

      // Assert
      const sent = t.mail.to(email)
      expect(sent).toHaveLength(1)
      expect(sent[0]).toMatchObject({ subject: 'Seus horários foram cancelados', fromName: 'Favo, em nome de Ana Souza' })
      expect(sent[0].text).toContain('Olá, Beatriz.')
      expect(sent[0].text).toContain(`${formatDateBr(DAY)}, às 09:00`)
      expect(sent[0].text).toContain(`${formatDateBr(NEXT_DAY)}, às 10:30`)
    })

    it('AC-12 · writes to the guardian of a minor without the name of the minor, the reason or psychology', async () => {
      // Arrange
      const owner = await psychologist()
      const minor = await registerMinor(owner)
      await scheduledIds(owner, { patientId: minor.id, date: DAY, time: '09:00' })

      // Act
      await cancelAll(owner)

      // Assert
      const [message] = t.mail.to(minor.email)
      expect(message.subject).toBe('Seu horário foi cancelado')
      expect(message.text).toContain('Olá, Regina.')
      expect(`${message.subject} ${message.text} ${message.html}`).not.toMatch(/Theo|férias|psic|terap|sess[ãa]o|consulta/i)
    })

    it.each([
      ['two people with the same e-mail get one each, with their own sessions', 'Rui Sampaio', ['Beatriz', 'Rui']],
      ['two registrations of the same person get one', 'Beatriz Sampaio', ['Beatriz']],
    ])('AC-12 · %s', async (_what, name, names) => {
      // Arrange
      const owner = await psychologist()
      const email = fakeEmail()
      const patients = [await registerPatient(owner, { email }), await registerPatient(owner, { email, name })]
      await scheduledIds(owner, { patientId: patients[0], date: DAY, time: '09:00' })
      await scheduledIds(owner, { patientId: patients[1], date: DAY, time: '10:00' })

      // Act
      await cancelAll(owner)

      // Assert
      expect(t.mail.to(email).map((message) => /Olá, (.+)\./.exec(message.text)?.[1])).toEqual(names)
    })

    it('AC-12 · sends nothing to who has no e-mail, nor to the e-mail of a minor', async () => {
      // Arrange
      const owner = await psychologist()
      const email = fakeEmail()
      const guardians = [{ name: 'Regina Albuquerque', relationship: 'Mãe', phone: '11912345678' }]
      const patientId = await registerPatient(owner, { email, birthDate: bornYearsAgo(9), guardians })
      await scheduledIds(owner, { patientId, date: DAY, time: '09:00' })

      // Act
      const response = await cancelAll(owner)

      // Assert
      expect(response.body.sessions).toBe(1)
      expect(t.mail.to(email)).toEqual([])
    })

    it('AC-21 · a failure to send keeps the block and logs nothing of the patient', async () => {
      // Arrange
      const owner = await psychologist()
      const email = fakeEmail()
      const patientId = await registerPatient(owner, { email })
      const ids = await scheduledIds(owner, { patientId, date: DAY, time: '09:00' })
      t.mail.failing = true

      // Act
      const response = await cancelAll(owner).finally(() => (t.mail.failing = false))

      // Assert
      expect(response.status).toBe(201)
      expect((await storedAppointments(t, ids))[0].status).toBe('cancelled')
      const log = t.logger.lines.join('\n')
      expect(log).toContain('Failed to send the notice of a cancellation')
      for (const secret of [email, 'Beatriz', 'vacation']) expect(log).not.toContain(secret)
    })
  })

  describe('what a block does', () => {
    it('AC-13 · lists the blocks that touch the days asked for', async () => {
      // Arrange
      const owner = await psychologist()
      await block(owner).expect(201)
      await block(owner, { ...NOON, from: WEEK_LATER, to: WEEK_LATER }).expect(201)

      // Act
      const response = await blocks(owner, NEXT_DAY, addDays(NEXT_DAY, 1))

      // Assert
      expect(response.body.blocks).toEqual([{ id: expect.any(String) as string, ...VACATION }])
    })

    it.each([{}, { allowOverlap: true }])('AC-14 · refuses a session inside the block, with %o', async (extra) => {
      // Arrange
      const owner = await psychologist()
      await block(owner, NOON).expect(201)

      // Act
      const response = await owner.schedule({ date: DAY, time: '11:30', ...extra })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual(blocked(DAY))
      expect(await t.prisma.appointment.count({ where: { accountId: owner.accountId } })).toBe(0)
    })

    it.each(['11:10', '13:00'])('AC-14 · accepts a session at %s, which only touches the block', async (time) => {
      // Arrange
      const owner = await psychologist()
      await block(owner, NOON).expect(201)

      // Act
      const response = await owner.schedule({ date: DAY, time })

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-14 · refuses to move a session into the block', async () => {
      // Arrange
      const owner = await psychologist()
      await block(owner).expect(201)
      const [id] = await scheduledIds(owner, { date: WEEK_LATER, time: '09:00' })

      // Act
      const response = await owner.change(id, { date: DAY, time: '09:00', durationMinutes: 50, type: 'session', notes: null, scope: 'this', revision: 1, allowOverlap: true })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual(blocked(DAY))
      expect((await storedAppointments(t, [id]))[0].startsAt).toEqual(new Date(`${WEEK_LATER}T12:00:00Z`))
    })

    const SERIES = { date: DAY, time: '09:00', repeat: { frequency: 'weekly', count: 3 } }

    it('AC-15 · tells the blocked days of a series', async () => {
      // Arrange
      const owner = await psychologist()
      await block(owner, { from: WEEK_LATER, to: WEEK_LATER }).expect(201)

      // Act
      const response = await owner.schedule(SERIES)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual(blocked(WEEK_LATER))
    })

    it('AC-15 · schedules the series without its blocked days', async () => {
      // Arrange
      const owner = await psychologist()
      await block(owner, { from: WEEK_LATER, to: WEEK_LATER }).expect(201)

      // Act
      const response = await owner.schedule({ ...SERIES, skipBlocked: true })

      // Assert
      expect(response.status).toBe(201)
      expect((response.body.appointments as { start: string }[]).map(({ start }) => start.slice(0, 10))).toEqual([DAY, addDays(DAY, 14)])
    })

    it('AC-15 · refuses a series that is blocked from end to end, even without its blocked days', async () => {
      // Arrange
      const owner = await psychologist()
      await block(owner, { to: addDays(DAY, 14) }).expect(201)

      // Act
      const response = await owner.schedule({ ...SERIES, skipBlocked: true })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual(blocked(DAY, WEEK_LATER, addDays(DAY, 14)))
    })

    it('AC-16 · a session kept inside the block still takes notes and a payment', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await scheduledIds(owner, { date: DAY, time: '09:00', fee: '180.00' })
      await block(owner, { sessions: { action: 'keep', ids } }).expect(201)

      // Act
      const response = await owner.change(ids[0], { date: DAY, time: '09:00', durationMinutes: 50, type: 'session', notes: 'Trazer desenho', scope: 'this', revision: 1 })

      // Assert
      expect(response.status).toBe(200)
      await owner.pay(ids[0], { paidOn: TODAY }).expect(200)
    })

    it('AC-17 · a weekly block is in every later week, and not before it starts', async () => {
      // Arrange
      const owner = await psychologist()
      await block(owner, { ...NOON, weekly: true }).expect(201)
      const later = addDays(DAY, 70)

      // Act
      const responses = [await blocks(owner, later, later), await blocks(owner, addDays(later, 1), addDays(later, 2)), await blocks(owner, addDays(DAY, -7), addDays(DAY, -1))]

      // Assert
      expect(responses.map((response) => (response.body.blocks as unknown[]).length)).toEqual([1, 0, 0])
      expect((await owner.schedule({ date: later, time: '12:00' })).body).toEqual(blocked(later))
    })

    it('AC-18 · without the block, the time accepts sessions again and the cancelled ones stay cancelled', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await scheduledIds(owner, { date: DAY, time: '09:00' })
      const { body } = await block(owner, { sessions: { action: 'cancel', ids } }).expect(201)

      // Act
      const response = await unblock(owner, body.block.id as string)

      // Assert
      expect(response.status).toBe(204)
      expect((await storedAppointments(t, ids))[0].status).toBe('cancelled')
      await owner.schedule({ date: DAY, time: '09:00' }).expect(201)
    })
  })

  describe('access', () => {
    it('AC-19 · the blocks and the hours of an account are only of it', async () => {
      // Arrange
      const [owner, stranger] = [await psychologist(), await psychologist()]
      const { body } = await block(owner).expect(201)
      await saveSettings(owner, { workingHours: [{ weekday: 1, start: '08:00', end: '12:00' }], reminders: REMINDERS }).expect(200)

      // Act
      const response = await unblock(stranger, body.block.id as string)

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: BLOCK_MESSAGES.notFound })
      expect((await blocks(owner)).body.blocks).toHaveLength(1)
      expect((await blocks(stranger)).body.blocks).toEqual([])
      expect((await stranger.as('get', '/api/schedule-settings')).body.workingHours).toEqual([])
      await stranger.schedule({ date: DAY, time: '09:00' }).expect(201)
    })

    it('AC-19 · never lists nor cancels the sessions of another account', async () => {
      // Arrange
      const [owner, stranger] = [await psychologist(), await psychologist()]
      const ids = await scheduledIds(owner, { date: DAY, time: '09:00' })

      // Act
      const response = await block(stranger, { sessions: { action: 'cancel', ids } })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.sessions).toEqual([])
      expect((await storedAppointments(t, ids))[0].status).toBe('scheduled')
    })

    const ROUTES = [
      ['get', '/api/schedule-settings'],
      ['put', '/api/schedule-settings'],
      ['get', '/api/schedule-blocks'],
      ['post', '/api/schedule-blocks'],
      ['post', '/api/schedule-blocks/preview'],
      ['delete', `/api/schedule-blocks/${randomUUID()}`],
    ] as const

    it.each(ROUTES)('AC-20 · %s %s answers 401 without a token', async (method, path) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](path)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it('AC-20 · the platform admin gets 403 in every route', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)

      // Act
      const responses = await Promise.all(ROUTES.map(([method, path]) => admin.as(method, path)))

      // Assert
      expect(responses.map((response) => response.status)).toEqual(ROUTES.map(() => 403))
    })
  })
})
