import { randomUUID } from 'node:crypto'
import { addDays, saoPauloInstant, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import request from 'supertest'
import { HomeService } from '../src/home/home.service'
import { platformAdmin } from './support/platform-admin'
import { memberToken, type Psychologist, scheduledIds, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

/** A Wednesday, 11:00 in Brasília: fixed, so no test depends on the hour or on the day of the month it runs. */
const TODAY = '2026-10-14'
const NOW = saoPauloInstant(TODAY, '11:00')
const at = (date: string, time: string) => saoPauloInstant(date, time).toISOString()

interface NewSession {
  date?: string
  time?: string
  fee?: string
  patientId?: string
  notes?: string
  paidOn?: string
  cancelled?: boolean
}

// SPEC-021 · See what needs attention on the start page (needs the database from docker-compose.yml)
describe('home', () => {
  let t: TestApp
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  const psychologist = (patientName?: string) => signedInPsychologist(t, created, patientName)
  const homeOf = ({ accountId, userId }: { accountId: string; userId: string }) =>
    t.app.get(HomeService).get({ accountId, userId } as Parameters<HomeService['get']>[0], NOW)

  /** Schedules each session, pays it and cancels it as asked; gives the ids in the same order. */
  async function sessions(owner: Psychologist, ...list: NewSession[]) {
    const ids: string[] = []
    for (const { paidOn, cancelled, ...session } of list) {
      const [id] = await scheduledIds(owner, { date: TODAY, time: '09:00', allowOverlap: true, ...session })
      if (paidOn) await owner.pay(id, { paidOn }).expect(200)
      if (cancelled) await owner.cancel(id, { scope: 'this' }).expect(200)
      ids.push(id)
    }
    return ids
  }

  describe('next session', () => {
    it('AC-2 · is the first of today still to start, with the age and the guardian of a child', async () => {
      // Arrange
      const owner = await psychologist()
      const childId = await owner.addChild()
      const [, nextId] = await sessions(owner, { time: '09:00' }, { time: '14:00', patientId: childId }, { time: '16:00' }, { time: '13:00', cancelled: true })

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.next).toEqual({
        appointmentId: nextId,
        patientId: childId,
        patientName: 'Lucas Lima',
        start: at(TODAY, '14:00'),
        age: expect.any(Number) as number,
        guardian: { name: 'Paula Lima', relationship: 'Mãe' },
      })
    })

    it('AC-2 · has no guardian for an adult', async () => {
      // Arrange
      const owner = await psychologist('Maria Oliveira')
      await sessions(owner, { time: '14:00' })

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.next).toMatchObject({ patientName: 'Maria Oliveira', guardian: null })
    })

    it('AC-3 · is null when the only ones left are of another day', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, { time: '09:00' }, { date: addDays(TODAY, 1) })

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.next).toBeNull()
    })
  })

  describe('numbers', () => {
    it('AC-4 · counts the sessions of the month, done and upcoming, without the cancelled ones', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(
        owner,
        { date: '2026-10-01', time: '00:00' },
        { time: '11:00' },
        { time: '11:01' },
        { date: '2026-10-31', time: '23:30' },
        { date: '2026-10-20', cancelled: true },
        { date: '2026-09-30', time: '23:59' },
        { date: '2026-11-01', time: '00:00' },
      )

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.month).toMatchObject({ appointments: 4, done: 2, upcoming: 2 })
    })

    it('AC-5 · adds up what was paid of the sessions of the month', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(
        owner,
        { date: '2026-10-02', fee: '180.10', paidOn: '2026-10-02' },
        { date: '2026-10-20', fee: '180.20', paidOn: '2026-10-05' },
        { date: '2026-10-03', fee: '90.00' },
        { date: '2026-09-10', fee: '70.00', paidOn: '2026-10-05' },
        { date: '2026-10-04', fee: '60.00', paidOn: '2026-10-04', cancelled: true },
      )

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.month).toMatchObject({ received: '360.30', paid: 2 })
    })

    it('AC-6, AC-10 · adds up what is due, of any month, by who owes the most', async () => {
      // Arrange
      const owner = await psychologist('Marina Duarte')
      const other = await owner.addPatient('Theo Reis')
      await sessions(
        owner,
        { date: '2026-08-05', fee: '180.00' },
        { fee: '180.00' },
        { fee: '200.00', patientId: other },
        { date: '2026-10-20', fee: '500.00', patientId: other },
        { patientId: other },
        { fee: '0.00', patientId: other },
        { fee: '900.00', patientId: other, cancelled: true },
        { fee: '900.00', patientId: other, paidOn: TODAY },
      )

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.due).toEqual({
        amount: '560.00',
        appointments: 3,
        patients: 2,
        first: [
          { patientId: owner.patientId, patientName: 'Marina Duarte', amount: '360.00' },
          { patientId: other, patientName: 'Theo Reis', amount: '200.00' },
        ],
      })
    })

    it('AC-11 · names the 5 who owe the most, and counts them all', async () => {
      // Arrange
      const owner = await psychologist()
      for (let i = 1; i <= 6; i++) await sessions(owner, { patientId: await owner.addPatient(`Paciente ${i}`), fee: `${i}00.00` })

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.due.patients).toBe(6)
      expect(home.due.first.map((debtor) => debtor.patientName)).toEqual(['Paciente 6', 'Paciente 5', 'Paciente 4', 'Paciente 3', 'Paciente 2'])
    })

    it('AC-7 · counts the active patients and the anamneses she started and did not finish', async () => {
      // Arrange
      const owner = await psychologist()
      await owner.addPatient('Pedro Reis')
      const inactive = await owner.addPatient('Rui Alves')
      await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
      await owner.saveAnamnesis({ revision: 0, answers: {} }, inactive).expect(200)
      await owner.deactivate(inactive).expect(200)

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.patients).toEqual({ active: 2, incompleteAnamneses: 1 })
    })
  })

  describe('lists', () => {
    it('AC-8, AC-18 · lists the sessions of today in Brasília, in order', async () => {
      // Arrange
      const owner = await psychologist('Otávio Lins')
      const [late, early] = await sessions(
        owner,
        { time: '23:30' },
        { time: '00:00' },
        { date: addDays(TODAY, -1), time: '23:30' },
        { date: addDays(TODAY, 1), time: '00:00' },
        { time: '10:00', cancelled: true },
      )

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.today).toEqual([
        { id: early, patientName: 'Otávio Lins', start: at(TODAY, '00:00') },
        { id: late, patientName: 'Otávio Lins', start: at(TODAY, '23:30') },
      ])
    })

    it('AC-9 · lists the sessions of the last 30 days without a note, the most recent first', async () => {
      // Arrange
      const owner = await psychologist('Otávio Lins')
      await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)
      const [older, recent, written] = await sessions(
        owner,
        { date: addDays(TODAY, -30), time: '00:00' },
        { time: '10:59' },
        { time: '08:00' },
        { date: addDays(TODAY, -31), time: '23:30' },
        { time: '11:30' },
        { time: '09:30', cancelled: true },
      )
      await owner.writeNote({ id: randomUUID(), date: TODAY, time: '08:00', text: 'Texto inventado', appointmentId: written }).expect(201)

      // Act
      const home = await homeOf(owner)

      // Assert
      const of = { patientId: owner.patientId, patientName: 'Otávio Lins' }
      expect(home.notes).toEqual({
        total: 2,
        first: [
          { appointmentId: recent, ...of, start: at(TODAY, '10:59') },
          { appointmentId: older, ...of, start: at(addDays(TODAY, -30), '00:00') },
        ],
      })
    })

    it('AC-11 · names 5 of the sessions without a note, and counts them all', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, ...Array.from({ length: 7 }, (_, i) => ({ time: `0${i + 1}:00` })))

      // Act
      const home = await homeOf(owner)

      // Assert
      expect(home.notes.total).toBe(7)
      expect(home.notes.first).toHaveLength(5)
    })
  })

  describe('access', () => {
    const NOTHING = {
      next: null,
      today: [],
      month: { appointments: 0, done: 0, upcoming: 0, received: '0.00', paid: 0 },
      due: { amount: '0.00', appointments: 0, patients: 0, first: [] },
      patients: { active: 1, incompleteAnamneses: 0 },
      notes: { total: 0, first: [] },
      reviews: { total: 0, first: [] },
    }

    it('AC-15 · has nothing of another account', async () => {
      // Arrange
      const [owner, other] = [await psychologist(), await psychologist('Paciente de Outra Conta')]
      await sessions(other, { date: todayInSaoPaulo(), time: '00:00', fee: '100.00' }, { date: todayInSaoPaulo(), time: '23:59' })

      // Act
      const response = await owner.as('get', '/api/home')

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual(NOTHING)
    })

    it('SPEC-021 · leaves out what only another psychologist of the account can write', async () => {
      // Arrange
      const [owner, colleague] = [await psychologist(), await psychologist()]
      await sessions(owner, { date: todayInSaoPaulo(), time: '00:00' })
      await owner.saveAnamnesis({ revision: 0, answers: {} }).expect(200)

      // Act
      const response = await request(t.app.getHttpServer()).get('/api/home').set('Authorization', `Bearer ${memberToken(t, owner, colleague)}`)

      // Assert
      expect(response.body).toMatchObject({ month: { appointments: 1 }, notes: { total: 0, first: [] }, patients: { active: 1, incompleteAnamneses: 0 } })
    })

    it('AC-16 · without a session answers 401', async () => {
      // Act
      const response = await request(t.app.getHttpServer()).get('/api/home')

      // Assert
      expect(response.status).toBe(401)
      expect(response.body.message).toBe(SESSION_MESSAGES.signInRequired)
    })

    it('AC-16 · refuses the platform admin', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)

      // Act
      const response = await admin.as('get', '/api/home')

      // Assert
      expect(response.status).toBe(403)
      expect(response.body.message).toBe(SESSION_MESSAGES.noAccess)
    })

    it('AC-17 · carries no clinical content', async () => {
      // Arrange
      const owner = await psychologist()
      const secret = `Conteúdo sigiloso ${randomUUID()}`
      await owner.saveAnamnesis({ revision: 0, answers: { school: secret } }).expect(200)
      const [id] = await sessions(owner, { date: todayInSaoPaulo(), time: '00:00', notes: secret }, { date: todayInSaoPaulo(), time: '23:59', notes: secret })
      await owner.writeNote({ id: randomUUID(), date: '2026-10-01', time: '09:00', text: secret, appointmentId: id }).expect(201)

      // Act
      const response = await owner.as('get', '/api/home')

      // Assert
      expect(response.status).toBe(200)
      expect(response.text).not.toContain(secret)
    })

    it('AC-17 · writes the name of no patient in the log', async () => {
      // Arrange
      const owner = await psychologist('Lucas Sigiloso')
      await sessions(owner, { date: todayInSaoPaulo(), time: '23:59', fee: '100.00' })
      t.logger.lines.length = 0

      // Act
      await owner.as('get', '/api/home').expect(200)

      // Assert
      expect(t.logger.lines.join('\n')).not.toContain('Lucas Sigiloso')
    })
  })
})
