import { addDays, AUTH_MESSAGES, DEFAULT_SCHEDULE_SETTINGS, formatDateBr, PATIENT_MESSAGES, REMINDER_MESSAGES, saoPauloInstant, SESSION_MESSAGES, TOO_MANY_ATTEMPTS, todayInSaoPaulo } from '@favo/shared'
import { randomInt, randomUUID } from 'node:crypto'
import request from 'supertest'
import { ConfigService } from '@nestjs/config'
import { ScheduleSettingsService } from '../src/appointments/schedule-settings.service'
import { hashToken } from '../src/auth/tokens'
import { MailQueue } from '../src/mail/mail-queue.service'
import { MailRefused } from '../src/mail/mail.service'
import { ReminderSender } from '../src/reminders/reminder-sender.service'
import { bornYearsAgo, registerMinor, registerPatient } from './support/minors'
import { platformAdmin } from './support/platform-admin'
import { type Psychologist, scheduledIds, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, fakeEmail, fakeIp, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()

interface Setup {
  reminders?: object
  patient?: object
  time?: string
}

// SPEC-031 · Remind the patients by e-mail (needs the database from docker-compose.yml)
describe('reminders', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterEach(() => {
    t.mail.failing = false
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  function psychologist() {
    return signedInPsychologist(t, created)
  }

  /** Years ahead, so that no other API running on this database at the same time reminds of it. */
  function farDay() {
    return addDays(TODAY, randomInt(4_000, 26_000))
  }

  const send = (day: string, time = '08:00') => t.app.get(ReminderSender).send(() => saoPauloInstant(day, time))
  const settings = (owner: Psychologist, reminders: object = {}) =>
    owner.as('put', '/api/schedule-settings').send({ workingHours: [], reminders: { ...DEFAULT_SCHEDULE_SETTINGS.reminders, enabled: true, ...reminders } })
  const visit = (path: 'read' | 'answer' | 'stop', body: object, ip = fakeIp()) =>
    request(t.app.getHttpServer()).post(`/api/reminder-links/${path}`).set('X-Forwarded-For', ip).send(body)

  /** A session of an adult who accepted the reminders, on a day of its own; `before` is the day before it. */
  async function session({ reminders, patient, time = '09:00' }: Setup = {}) {
    const owner = await psychologist()
    await settings(owner, reminders).expect(200)
    const email = fakeEmail()
    const patientId = await registerPatient(owner, { email, acceptsReminders: true, ...patient })
    const day = farDay()
    const [id] = await scheduledIds(owner, { patientId, date: day, time })
    return { owner, email, patientId, day, before: addDays(day, -1), id }
  }

  /** A session reminded of, and the token of its links. */
  async function reminded(setup: Setup = {}) {
    const scheduled = await session(setup)
    await send(scheduled.before)
    return { ...scheduled, token: t.mail.lastLinkTo(scheduled.email, 'answer') }
  }

  const answerOf = async (owner: Psychologist, day: string) =>
    ((await owner.list({ from: day, to: day })).body.appointments as { reminderAnswer: string | null }[]).map((appointment) => appointment.reminderAnswer)

  describe('settings', () => {
    it('AC-1 · saves when to send and if it asks for an answer', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await settings(owner, { daysBefore: 2, asksAnswer: false })

      // Assert
      expect(response.body.reminders).toEqual({ enabled: true, daysBefore: 2, asksAnswer: false })
    })
  })

  describe('consent', () => {
    it('AC-2 · keeps when the reminders were accepted, and the date of the first time', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await registerPatient(owner, { email: fakeEmail(), acceptsReminders: true })
      const { body: patient } = await owner.as('get', `/api/patients/${id}`)

      // Act
      const response = await owner.as('put', `/api/patients/${id}`).send({ ...patient, acceptsReminders: true })

      // Assert
      expect(patient.remindersAcceptedAt).toMatch(new RegExp(`^${new Date().toISOString().slice(0, 10)}`))
      expect(response.body.remindersAcceptedAt).toBe(patient.remindersAcceptedAt)
    })

    it('AC-2 · without the choice they are not accepted, and the choice may be taken back', async () => {
      // Arrange
      const owner = await psychologist()
      const never = await registerPatient(owner, { email: fakeEmail() })
      const id = await registerPatient(owner, { email: fakeEmail(), acceptsReminders: true })
      const { body: patient } = await owner.as('get', `/api/patients/${id}`)

      // Act
      const response = await owner.as('put', `/api/patients/${id}`).send({ ...patient, acceptsReminders: false })

      // Assert
      expect(response.body.remindersAcceptedAt).toBeNull()
      expect((await owner.as('get', `/api/patients/${never}`)).body.remindersAcceptedAt).toBeNull()
    })

    it('AC-3 · refuses to accept without an e-mail of who would receive', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.as('post', '/api/patients').send({ name: 'Beatriz Sampaio', birthDate: bornYearsAgo(35), phone: '11912345678', acceptsReminders: true })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ acceptsReminders: PATIENT_MESSAGES.remindersEmail })
    })

    it('AC-3 · refuses to take away the e-mail of who had accepted, even without sending the choice', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await registerPatient(owner, { email: fakeEmail(), acceptsReminders: true })
      const { body: patient } = await owner.as('get', `/api/patients/${id}`)

      // Act
      const response = await owner.as('put', `/api/patients/${id}`).send({ ...patient, email: null })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { acceptsReminders: PATIENT_MESSAGES.remindersEmail } })
      expect((await owner.as('get', `/api/patients/${id}`)).body).toEqual(patient)
    })

    it('AC-4 · a form saved without touching the choice does not accept again for who stopped', async () => {
      // Arrange
      const { owner, patientId, token } = await reminded()
      const { body: patient } = await owner.as('get', `/api/patients/${patientId}`)
      await visit('stop', { token }).expect(204)

      // Act
      const response = await owner.as('put', `/api/patients/${patientId}`).send(patient)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.remindersAcceptedAt).toBeNull()
    })
  })

  describe('sending', () => {
    it('AC-5 · sends the day before, from 08:00, what was approved', async () => {
      // Arrange
      const { email, day, before } = await session()

      // Act
      await send(before)

      // Assert
      const sent = t.mail.to(email)
      expect(sent).toHaveLength(1)
      const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(day))
      expect(sent[0]).toMatchObject({ subject: 'Seu horário de amanhã', fromName: 'Favo, em nome de Ana Souza' })
      expect(sent[0].text).toContain('Olá, Beatriz.')
      expect(sent[0].text).toContain(`Você tem um horário com Ana Souza amanhã, ${weekday}, ${formatDateBr(day)}, às 09:00.`)
      expect(sent[0].html).toMatch(/<a href="[^"]+\/answer\?token=[\w-]+"[^>]*>Responder<\/a>/)
      expect(sent[0].html).toMatch(/Não quer mais receber\? <a href="[^"]+\/stop-reminders\?token=[\w-]+">Cancele os lembretes<\/a>\./)
    })

    it('AC-6 · sends two days before, without "amanhã"', async () => {
      // Arrange
      const { email, day } = await session({ reminders: { daysBefore: 2 } })

      // Act
      await send(addDays(day, -2))

      // Assert
      const [message] = t.mail.to(email)
      expect(message.subject).toBe(`Seu horário de ${formatDateBr(day).slice(0, 5)}`)
      expect(message.text).not.toContain('amanhã')
    })

    it('AC-6 · with one day before, sends nothing two days before', async () => {
      // Arrange
      const { email, day } = await session()

      // Act
      await send(addDays(day, -2))

      // Assert
      expect(t.mail.to(email)).toEqual([])
    })

    it('AC-6 · without asking for an answer, has no button', async () => {
      // Arrange
      const { email, before } = await session({ reminders: { asksAnswer: false } })

      // Act
      await send(before)

      // Assert
      const [message] = t.mail.to(email)
      expect(message.html).not.toContain('Responder')
      expect(message.text).not.toContain('/answer')
      expect(message.text).toContain('/stop-reminders?token=')
    })

    it('AC-7 · writes to the guardian of a minor, without the name of the minor', async () => {
      // Arrange
      const { owner, before, day } = await session()
      const child = await registerMinor(owner, { acceptsReminders: true })
      // Still a minor on a day so far ahead, which the registration would refuse
      await t.prisma.patient.update({ where: { id: child.id }, data: { birthDate: new Date(`${Number(day.slice(0, 4)) - 9}-01-01`) } })
      await scheduledIds(owner, { patientId: child.id, date: day, time: '10:00' })

      // Act
      await send(before)

      // Assert
      const [message] = t.mail.to(child.email)
      expect(message.text).toContain('Olá, Regina.')
      expect(`${message.subject} ${message.text} ${message.html}`).not.toContain('Theo')
    })

    it.each([
      ['the reminders are off', { reminders: { enabled: false } }],
      ['the patient did not accept', { patient: { acceptsReminders: false } }],
    ])('AC-8 · sends nothing when %s', async (_why, setup) => {
      // Arrange
      const { email, before } = await session(setup)

      // Act
      await send(before)

      // Assert
      expect(t.mail.to(email)).toEqual([])
    })

    it('AC-8 · sends nothing for a session cancelled, of an account deactivated, or of who has no e-mail any more', async () => {
      // Arrange
      const [cancelled, deactivated, silent] = [await session(), await session(), await session()]
      await cancelled.owner.cancel(cancelled.id, { scope: 'this' }).expect(200)
      await t.prisma.account.update({ where: { id: deactivated.owner.accountId }, data: { active: false } })
      await t.prisma.patient.update({ where: { id: silent.patientId }, data: { email: null } })

      // Act
      for (const { before } of [cancelled, deactivated, silent]) await send(before)

      // Assert
      expect([cancelled, deactivated, silent].flatMap(({ email }) => t.mail.to(email))).toEqual([])
    })

    it('SPEC-032 AC-20 · sends nothing while the account does not see patients', async () => {
      // Arrange
      const { owner, email, before } = await session()
      await owner.as('put', '/api/account/features').send({ seesPatients: false, subletsRooms: true }).expect(200)

      // Act
      await send(before)

      // Assert
      expect(t.mail.to(email)).toEqual([])
    })

    it('AC-9 · two checks at once, and another later, send only one e-mail', async () => {
      // Arrange
      const { email, before } = await session()
      await Promise.all([send(before), send(before), send(before)])

      // Act
      await send(before, '12:00')

      // Assert
      expect(t.mail.to(email)).toHaveLength(1)
    })

    it('AC-9 · a session moved gets another reminder, for its new time', async () => {
      // Arrange
      const { owner, email, id, day, before } = await reminded()
      await owner.change(id, { date: day, time: '15:00', durationMinutes: 50, type: 'session', notes: null, scope: 'this', revision: 1 }).expect(200)

      // Act
      await send(before, '10:00')

      // Assert
      const sent = t.mail.to(email)
      expect(sent).toHaveLength(2)
      expect(sent[1].text).toContain('às 15:00.')
    })

    it('AC-9 · a session moved and moved back gets another reminder, without the answer to the first', async () => {
      // Arrange
      const { owner, email, id, day, before, token } = await reminded()
      await visit('answer', { token, answer: 'declined' }).expect(200)
      const change = { date: day, durationMinutes: 50, type: 'session', notes: null, scope: 'this' }
      await owner.change(id, { ...change, time: '15:00', revision: 1 }).expect(200)
      await owner.change(id, { ...change, time: '09:00', revision: 2 }).expect(200)

      // Act
      await send(before, '10:00')

      // Assert
      expect(t.mail.to(email)).toHaveLength(2)
      expect(await answerOf(owner, day)).toEqual([null])
      await visit('read', { token }).expect(404)
      await visit('stop', { token }).expect(204)
    })

    /** Two sessions of the same morning, and what happens while the first reminder goes out. */
    async function whileSending(happens: (scheduled: Awaited<ReturnType<typeof session>>) => Promise<unknown>) {
      const scheduled = await session()
      const other = fakeEmail()
      const patientId = await registerPatient(scheduled.owner, { email: other, acceptsReminders: true })
      const [otherId] = await scheduledIds(scheduled.owner, { patientId, date: scheduled.day, time: '11:00' })
      jest.spyOn(t.mail, 'send').mockImplementationOnce(async () => {
        await happens({ ...scheduled, id: otherId, patientId })
      })
      return { ...scheduled, other }
    }

    it.each<[string, Parameters<typeof whileSending>[0]]>([
      ['the reminders were turned off', ({ owner }) => settings(owner, { enabled: false }).expect(200)],
      ['the account was deactivated', ({ owner }) => t.prisma.account.update({ where: { id: owner.accountId }, data: { active: false } })],
      ['the session was cancelled', ({ owner, id }) => owner.cancel(id, { scope: 'this' }).expect(200)],
      ['the acceptance was taken back', ({ patientId }) => t.prisma.patient.update({ where: { id: patientId }, data: { remindersAcceptedAt: null } })],
    ])('AC-8 · sends nothing when, since the check began, %s', async (_why, happens) => {
      // Arrange
      const { before, other } = await whileSending(happens)

      // Act
      await send(before)

      // Assert
      expect(t.mail.to(other)).toEqual([])
    })

    it('AC-11 · a check that goes on after 21:00 stops sending', async () => {
      // Arrange
      let time = '20:59'
      const { before, other } = await whileSending(() => Promise.resolve((time = '21:00')))

      // Act
      await t.app.get(ReminderSender).send(() => saoPauloInstant(before, time))

      // Assert
      expect(t.mail.to(other)).toEqual([])
    })

    it('AC-10 · a shutdown waits for the one being sent and leaves the others for when the API starts again', async () => {
      // Arrange
      const sender = new ReminderSender(t.prisma, t.mail, t.app.get(MailQueue), t.app.get(ScheduleSettingsService), t.app.get(ConfigService))
      const { before, other } = await whileSending(() => sender.onModuleDestroy())

      // Act
      await sender.send(() => saoPauloInstant(before, '08:00'))

      // Assert
      expect(t.mail.to(other)).toEqual([])
      expect(await t.prisma.reminder.count({ where: { appointment: { patient: { email: other } } } })).toBe(0)
    })

    it('AC-10 · tries again a refused one, three times in all, and the link of the last one works', async () => {
      // Arrange
      const { email, before } = await session()
      t.mail.failing = true
      await send(before, '08:00')
      await send(before, '09:00')
      t.mail.failing = false

      // Act
      await send(before, '10:00')

      // Assert
      expect(t.mail.to(email)).toHaveLength(1)
      await visit('read', { token: t.mail.lastLinkTo(email, 'answer') }).expect(200)
    })

    it.each([
      ['08:29', 0],
      ['08:30', 1],
    ])('AC-10 · refused at 08:00, at %s it was sent %i times', async (time, times) => {
      // Arrange
      const { email, before } = await session()
      t.mail.failing = true
      await send(before, '08:00')
      t.mail.failing = false

      // Act
      await send(before, time)

      // Assert
      expect(t.mail.to(email)).toHaveLength(times)
    })

    it('AC-10 · without an answer of the provider, does not try again, since it may have gone out', async () => {
      // Arrange
      const { email, before } = await session()
      jest.spyOn(t.mail, 'send').mockRejectedValueOnce(new TypeError('fetch failed'))
      await send(before, '08:00')

      // Act
      await send(before, '10:00')

      // Assert
      expect(t.mail.to(email)).toEqual([])
    })

    it('AC-10 · gives up after three times', async () => {
      // Arrange
      const { email, before } = await session()
      t.mail.failing = true
      for (const time of ['08:00', '09:00', '10:00']) await send(before, time)
      t.mail.failing = false

      // Act
      await send(before, '11:00')

      // Assert
      expect(t.mail.to(email)).toEqual([])
    })

    it('AC-10 · the failure of one does not stop the others', async () => {
      // Arrange
      const { owner, email, day, before } = await session()
      const other = fakeEmail()
      const patientId = await registerPatient(owner, { email: other, acceptsReminders: true })
      await scheduledIds(owner, { patientId, date: day, time: '11:00' })
      jest.spyOn(t.mail, 'send').mockRejectedValueOnce(new MailRefused(`Refused ${email}`, 422))

      // Act
      await send(before)

      // Assert
      expect([t.mail.to(email).length, t.mail.to(other).length]).toEqual([0, 1])
    })

    it('AC-11 · sends nothing at night nor on the day of the session', async () => {
      // Arrange
      const { email, day, before } = await session()

      // Act
      for (const [when, time] of [[before, '07:59'], [before, '21:00'], [day, '08:00']]) await send(when, time)

      // Assert
      expect(t.mail.to(email)).toEqual([])
    })

    it('AC-12 · says nothing about psychology, and shows a name with symbols as text', async () => {
      // Arrange
      const { owner, email, before } = await session({ patient: { name: '<b>Bia</b> Sampaio' } })
      await owner.as('put', '/api/account').send({ name: 'Ana <i>Souza</i>', accountName: 'Clínica Psicologia Viva' }).expect(200)

      // Act
      await send(before)

      // Assert
      const [message] = t.mail.to(email)
      expect(message.html).toContain('Olá, &lt;b&gt;Bia&lt;/b&gt;.')
      expect(message.html).toContain('com Ana &lt;i&gt;Souza&lt;/i&gt; amanhã')
      expect(`${message.subject} ${message.text} ${message.html}`).not.toMatch(/psic|terap|sess[ãa]o|consulta|atendimento|R\$|Viva/i)
    })
  })

  describe('answer', () => {
    it('AC-13 · the link shows the time and who with, and nothing of the patient', async () => {
      // Arrange
      const { token, day } = await reminded()

      // Act
      const response = await visit('read', { token })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ start: `${day}T12:00:00.000Z`, durationMinutes: 50, professionalName: 'Ana Souza', answer: null })
    })

    it('AC-13 · opening the link answers nothing', async () => {
      // Arrange
      const { owner, token, day } = await reminded()

      // Act
      await visit('read', { token }).expect(200)

      // Assert
      expect(await answerOf(owner, day)).toEqual([null])
    })

    it.each(['confirmed', 'declined'] as const)('AC-14 · keeps "%s"', async (answer) => {
      // Arrange
      const { token } = await reminded()

      // Act
      const response = await visit('answer', { token, answer })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.answer).toBe(answer)
    })

    it.each(['confirmed', 'declined'] as const)('AC-16 · shows "%s" in the schedule, without cancelling', async (answer) => {
      // Arrange
      const { owner, token, id, day } = await reminded()

      // Act
      await visit('answer', { token, answer }).expect(200)

      // Assert
      expect(await answerOf(owner, day)).toEqual([answer])
      expect((await owner.get(id)).body).toMatchObject({ status: 'scheduled', reminderAnswer: answer })
    })

    it('AC-14 · the answer may change', async () => {
      // Arrange
      const { owner, token, day } = await reminded()
      await visit('answer', { token, answer: 'declined' }).expect(200)

      // Act
      await visit('answer', { token, answer: 'confirmed' }).expect(200)

      // Assert
      expect(await answerOf(owner, day)).toEqual(['confirmed'])
    })

    it.each(['cancelled', 'moved', 'started'])('AC-15 · refuses the link of a session %s', async (what) => {
      // Arrange
      const { owner, token, id, day } = await reminded()
      const change = { date: day, time: '15:00', durationMinutes: 50, type: 'session', notes: null, scope: 'this', revision: 1 }
      if (what === 'cancelled') await owner.cancel(id, { scope: 'this' }).expect(200)
      if (what === 'moved') await owner.change(id, change).expect(200)
      if (what === 'started') {
        const startsAt = new Date(Date.now() - 60_000)
        await t.prisma.appointment.update({ where: { id }, data: { startsAt } })
        await t.prisma.reminder.updateMany({ where: { appointmentId: id }, data: { startsAt } })
      }

      // Act
      const responses = [await visit('read', { token }), await visit('answer', { token, answer: 'confirmed' })]

      // Assert
      expect(responses.map((response) => response.status)).toEqual([404, 404])
      expect(responses[0].body).toEqual({ message: REMINDER_MESSAGES.invalidLink })
      expect(await t.prisma.reminder.count({ where: { appointmentId: id, answer: { not: null } } })).toBe(0)
    })

    it.each(['read', 'answer', 'stop'] as const)('AC-15 · refuses a link that does not exist: %s', async (path) => {
      // Act
      const response = await visit(path, { token: 'nao-existe', answer: 'confirmed' })

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: REMINDER_MESSAGES.invalidLink })
    })

    it('AC-16 · a session moved after the answer has none', async () => {
      // Arrange
      const { owner, token, id, day } = await reminded()
      await visit('answer', { token, answer: 'confirmed' }).expect(200)

      // Act
      await owner.change(id, { date: day, time: '15:00', durationMinutes: 50, type: 'session', notes: null, scope: 'this', revision: 1 }).expect(200)

      // Assert
      expect(await answerOf(owner, day)).toEqual([null])
    })

    it('AC-17 · tells who is not coming until it is seen', async () => {
      // Arrange
      const { owner, token, day, id: appointment } = await reminded()
      await visit('answer', { token, answer: 'declined' }).expect(200)
      const { reminders } = (await owner.as('get', '/api/reminders/declined').expect(200)).body as { reminders: { id: string }[] }

      // Act
      const response = await owner.as('post', '/api/reminders/declined/seen').send({ ids: reminders.map(({ id }) => id) })

      // Assert
      expect(response.status).toBe(204)
      expect(reminders).toEqual([{ id: reminders[0].id, appointmentId: appointment, patientName: 'Beatriz Sampaio', byGuardian: false, start: `${day}T12:00:00.000Z` }])
      expect((await owner.as('get', '/api/reminders/declined')).body).toEqual({ reminders: [] })
    })
  })

  describe('stopping', () => {
    it('AC-18 · takes the acceptance back and sends nothing else', async () => {
      // Arrange
      const { owner, email, patientId, day, before, token } = await reminded()
      await scheduledIds(owner, { patientId, date: day, time: '16:00' })

      // Act
      const response = await visit('stop', { token })

      // Assert
      expect(response.status).toBe(204)
      await send(before, '12:00')
      expect(t.mail.to(email)).toHaveLength(1)
      expect((await owner.as('get', `/api/patients/${patientId}`)).body.remindersAcceptedAt).toBeNull()
    })

    it('AC-18 · works after the session was cancelled, and twice', async () => {
      // Arrange
      const { owner, id, token } = await reminded()
      await owner.cancel(id, { scope: 'this' }).expect(200)
      await visit('stop', { token }).expect(204)

      // Act
      const response = await visit('stop', { token })

      // Assert
      expect(response.status).toBe(204)
    })
  })

  describe('access and secrecy', () => {
    it('AC-19 · another account neither sees who is not coming nor marks it as seen', async () => {
      // Arrange
      const { owner, token } = await reminded()
      await visit('answer', { token, answer: 'declined' }).expect(200)
      const stranger = await psychologist()
      const { reminders } = (await owner.as('get', '/api/reminders/declined')).body as { reminders: { id: string }[] }

      // Act
      await stranger.as('post', '/api/reminders/declined/seen').send({ ids: reminders.map(({ id }) => id) }).expect(204)

      // Assert
      expect((await stranger.as('get', '/api/reminders/declined')).body).toEqual({ reminders: [] })
      expect((await owner.as('get', '/api/reminders/declined')).body.reminders).toHaveLength(1)
    })

    const ROUTES = [
      ['get', '/api/reminders/declined'],
      ['post', '/api/reminders/declined/seen'],
    ] as const

    it.each(ROUTES)('AC-19 · %s %s answers 401 without a token', async (method, path) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](path)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it('AC-19 · the platform admin gets 403', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)

      // Act
      const responses = await Promise.all(ROUTES.map(([method, path]) => admin.as(method, path)))

      // Assert
      expect(responses.map((response) => response.status)).toEqual([403, 403])
    })

    it('AC-20 · stores only the hash of the token', async () => {
      // Arrange
      const { token, id } = await reminded()

      // Act
      const stored = await t.prisma.reminder.findFirstOrThrow({ where: { appointmentId: id } })

      // Assert
      expect(stored.tokenHash).toBe(hashToken(token))
      expect(JSON.stringify(stored)).not.toContain(token)
    })

    it('AC-20 · limits the attempts of an IP over the three routes', async () => {
      // Arrange
      const ip = fakeIp()
      for (let i = 0; i < 60; i++) await visit(i % 2 ? 'read' : 'stop', { token: randomUUID() }, ip).expect(404)

      // Act
      const response = await visit('answer', { token: randomUUID(), answer: 'confirmed' }, ip)

      // Assert
      expect(response.status).toBe(429)
      expect(response.body).toEqual({ message: TOO_MANY_ATTEMPTS })
    })

    it('AC-21 · logs no name, e-mail or token, even when the sending fails', async () => {
      // Arrange
      const { email, token } = await reminded()
      const failing = await session()
      jest.spyOn(t.mail, 'send').mockRejectedValueOnce(new MailRefused(`Refused ${failing.email}`, 422))

      // Act
      await send(failing.before)

      // Assert
      const log = t.logger.lines.join('\n')
      expect(log).toContain('Failed to send a reminder')
      for (const secret of [email, failing.email, token, 'Beatriz']) expect(log).not.toContain(secret)
    })
  })
})
