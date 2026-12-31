import { addDays, APPOINTMENT_MESSAGES, BILLING_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import request from 'supertest'
import { type Psychologist, scheduledIds, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
const PAST = addDays(TODAY, -3)
const FUTURE = addDays(TODAY, 3)
/** Holds PAST and FUTURE, whatever the day the tests run. */
const PERIOD = { from: addDays(TODAY, -10), to: addDays(TODAY, 10) }
const NOTHING = { received: '0.00', due: '0.00', upcoming: '0.00', counts: { received: 0, due: 0, upcoming: 0 }, appointments: 0, withoutFee: 0 }

interface Session {
  date?: string
  time?: string
  fee?: string
  patientId?: string
  notes?: string
  paidOn?: string
  cancelled?: boolean
}

// SPEC-008 · See what was received and what is owed (needs the database from docker-compose.yml)
describe('billing', () => {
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

  /** Schedules each session, pays it and cancels it as asked; gives the ids in the same order. */
  async function sessions(owner: Psychologist, ...list: Session[]) {
    const ids: string[] = []
    for (const { paidOn, cancelled, ...session } of list) {
      const [id] = await scheduledIds(owner, { date: PAST, time: '10:00', fee: '200.00', allowOverlap: true, ...session })
      if (paidOn) await owner.pay(id, { paidOn }).expect(200)
      if (cancelled) await owner.cancel(id, { scope: 'this' }).expect(200)
      ids.push(id)
    }
    return ids
  }

  const idsOf = (response: { body: { appointments: { id: string }[] } }) => response.body.appointments.map((a) => a.id)

  describe('totals', () => {
    it('AC-1 · adds up what was received, what is due and what is still to come', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(
        owner,
        { fee: '180.00', paidOn: TODAY },
        { fee: '150.50', paidOn: TODAY, date: FUTURE },
        { fee: '200.00' },
        { fee: '200.00', date: FUTURE },
      )

      // Act
      const response = await owner.summary(PERIOD)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ received: '330.50', due: '200.00', upcoming: '200.00', counts: { received: 2, due: 1, upcoming: 1 }, appointments: 4, withoutFee: 0 })
    })

    it('AC-3 · a cancelled appointment, paid or not, enters no total nor the count', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, { cancelled: true }, { paidOn: TODAY, cancelled: true }, { cancelled: true, fee: undefined })

      // Act
      const response = await owner.summary(PERIOD)

      // Assert
      expect(response.body).toEqual(NOTHING)
    })

    it('AC-4 · adds up cents exactly', async () => {
      // Arrange
      const owner = await psychologist()
      const paid = { paidOn: TODAY }
      await sessions(owner, { fee: '0.10', ...paid }, { fee: '0.10', ...paid }, { fee: '0.10', ...paid }, { fee: '0.20', ...paid })

      // Act
      const response = await owner.summary(PERIOD)

      // Assert
      expect(response.body.received).toBe('0.50')
    })

    it.each([
      ['November', { from: '2026-11-01', to: '2026-11-30' }, '200.00'],
      ['December', { from: '2026-12-01', to: '2026-12-31' }, '0.00'],
    ])('AC-5 · a session of November paid in December: %s received', async (_, period, received) => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, { date: '2026-11-30', paidOn: '2026-12-05' })

      // Act
      const response = await owner.summary(period)

      // Assert
      expect(response.body.received).toBe(received)
    })

    it.each([
      ['December', { from: '2026-12-01', to: '2026-12-31' }, 1],
      ['January', { from: '2027-01-01', to: '2027-01-31' }, 0],
    ])('AC-6 · 22:00 of 31/12 in Brasília is in December: %s', async (_, period, count) => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, { date: '2026-12-31', time: '22:00' })

      // Act
      const response = await owner.summary(period)

      // Assert
      expect(response.body.appointments).toBe(count)
    })

    it('AC-7 · counts the appointments without a fee, apart from the ones without charge', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, { fee: undefined }, { fee: '0.00' }, { fee: '200.00' })

      // Act
      const response = await owner.summary(PERIOD)

      // Assert
      expect(response.body).toEqual({
        ...NOTHING,
        due: '200.00',
        counts: { received: 0, due: 1, upcoming: 0 },
        appointments: 3,
        withoutFee: 1,
      })
    })

    it('AC-10 · considers only the days of the period, both included', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, { date: '2026-11-30' }, { date: '2026-12-01' }, { date: '2026-12-15', time: '23:30' }, { date: '2026-12-16' })

      // Act
      const response = await owner.summary({ from: '2026-12-01', to: '2026-12-15' })

      // Assert
      expect(response.body.appointments).toBe(2)
    })

    it('AC-13 · without a period, adds up all time of one patient', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await owner.addPatient('Pedro Reis')
      await sessions(
        owner,
        { date: '2024-03-10', fee: '100.00', paidOn: TODAY },
        { date: '2025-03-10', fee: '50.00' },
        { date: addDays(TODAY, 200), fee: '70.00' },
        { patientId: other, fee: '999.00' },
      )

      // Act
      const response = await owner.summary({ patientId: owner.patientId })

      // Assert
      expect(response.body).toEqual({
        received: '100.00',
        due: '50.00',
        upcoming: '70.00',
        counts: { received: 1, due: 1, upcoming: 1 },
        appointments: 3,
        withoutFee: 0,
      })
    })

    it('SPEC-022 AC-24 · counts what each total adds up, without the cancelled, the ones without a fee nor without charge', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(
        owner,
        { paidOn: TODAY },
        { paidOn: TODAY },
        { paidOn: TODAY, cancelled: true },
        {},
        { fee: undefined },
        { fee: '0.00' },
        { date: FUTURE },
        { date: FUTURE, cancelled: true },
      )

      // Act
      const response = await owner.summary({ patientId: owner.patientId })

      // Assert
      expect(response.body.counts).toEqual({ received: 2, due: 1, upcoming: 1 })
    })

    it('AC-16 · an inactive patient still owes', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, {})
      await owner.deactivate(owner.patientId).expect(200)

      // Act
      const response = await owner.summary(PERIOD)

      // Assert
      expect(response.body.due).toBe('200.00')
    })
  })

  describe('appointments', () => {
    it('AC-8 · lists the appointments, the oldest first, each with its situation', async () => {
      // Arrange
      const owner = await psychologist()
      const [upcoming, due, paid, cancelled] = await sessions(
        owner,
        { date: FUTURE },
        { time: '11:00' },
        { time: '10:00', paidOn: TODAY },
        { time: '12:00', cancelled: true },
      )

      // Act
      const response = await owner.billed(PERIOD)

      // Assert
      expect(response.body).toMatchObject({ total: 4, page: 1, size: 10 })
      expect(response.body.appointments.map((a: { id: string; situation: string }) => [a.id, a.situation])).toEqual([
        [paid, 'paid'],
        [due, 'due'],
        [cancelled, 'cancelled'],
        [upcoming, 'upcoming'],
      ])
      expect(response.body.appointments[0]).toMatchObject({ patientName: 'Maria Oliveira', fee: '200.00' })
    })

    it('AC-7 · without a fee or without charge, an appointment has no situation', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, { fee: undefined, time: '10:00' }, { fee: '0.00', time: '11:00' })

      // Act
      const response = await owner.billed(PERIOD)

      // Assert
      expect(response.body.appointments.map((a: { fee: string; situation: null }) => [a.fee, a.situation])).toEqual([
        [null, null],
        ['0.00', null],
      ])
    })

    it.each(['paid', 'due', 'upcoming', 'cancelled'])('AC-9 · filters by the situation %s', async (situation) => {
      // Arrange
      const owner = await psychologist()
      const [paid, due, upcoming, cancelled] = await sessions(owner, { paidOn: TODAY }, {}, { date: FUTURE }, { cancelled: true }, { fee: '0.00' })

      // Act
      const response = await owner.billed({ ...PERIOD, situation })

      // Assert
      expect(idsOf(response)).toEqual([{ paid, due, upcoming, cancelled }[situation]])
      expect(response.body.total).toBe(1)
    })

    it('AC-11 · gives a page at a time, with the total', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await sessions(owner, { time: '08:00' }, { time: '09:00' }, { time: '10:00' })

      // Act
      const response = await owner.billed({ ...PERIOD, page: '2', size: '2' })

      // Assert
      expect(idsOf(response)).toEqual([ids[2]])
      expect(response.body).toMatchObject({ total: 3, page: 2, size: 2 })
    })

    it('AC-14 · lists what one patient owes, of all time, the oldest first', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await owner.addPatient('Pedro Reis')
      const [recent, old] = await sessions(
        owner,
        { date: PAST },
        { date: '2024-03-10' },
        { date: FUTURE },
        { paidOn: TODAY },
        { cancelled: true },
        { patientId: other },
      )

      // Act
      const response = await owner.billed({ patientId: owner.patientId, situation: 'due' })

      // Assert
      expect(idsOf(response)).toEqual([old, recent])
    })
  })

  describe('errors and access', () => {
    const routes = ['summary', 'billed'] as const

    it.each(
      routes.flatMap((route) => [
        [route, { from: '2026-12-02', to: '2026-12-01' }, 'to', BILLING_MESSAGES.period] as const,
        [route, { from: '2026-12-01' }, 'to', BILLING_MESSAGES.period] as const,
        [route, {}, 'to', BILLING_MESSAGES.period] as const,
        [route, { from: '2026-02-30', to: '2026-12-01' }, 'from', APPOINTMENT_MESSAGES.date] as const,
      ]),
    )('AC-18 · %s refuses %o', async (route, query, field, message) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner[route](query)

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ [field]: message })
    })

    it.each([
      ['oldest', [0, 1, 2, 3]],
      ['newest', [3, 2, 1, 0]],
    ])('SPEC-023 AC-26 · with the order %s, no page repeats nor skips one of two sessions at the same time', async (order, expected) => {
      // Arrange
      const owner = await psychologist()
      const [first, a, b, last] = await sessions(owner, { time: '08:00' }, { time: '09:00' }, { time: '09:00' }, { time: '10:00' })
      const ids = [first, ...[a, b].sort(), last]

      // Act
      const pages = [await owner.billed({ ...PERIOD, order, size: '2' }), await owner.billed({ ...PERIOD, order, size: '2', page: '2' })]

      // Assert
      expect(pages.flatMap(idsOf)).toEqual(expected.map((index) => ids[index]))
    })

    it('SPEC-023 AC-26 · refuses an unknown order', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.billed({ ...PERIOD, order: 'fee' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ order: 'Escolha uma ordem válida.' })
    })

    it('AC-18 · refuses an unknown situation', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.billed({ ...PERIOD, situation: 'pending' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ situation: BILLING_MESSAGES.situation })
    })

    const strangers = ['no patient', 'their patient', 'an invalid id']

    it.each(strangers)("AC-19 · never adds up another account's appointments (%s)", async (which) => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      await sessions(other, {}, { paidOn: TODAY })
      const patientId = { 'no patient': '', 'their patient': other.patientId, 'an invalid id': 'nao-e-um-id' }[which]!

      // Act
      const response = await owner.summary({ ...PERIOD, patientId })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual(NOTHING)
    })

    it.each(strangers)("AC-19 · never lists another account's appointments (%s)", async (which) => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      await sessions(other, {}, { paidOn: TODAY })
      const patientId = { 'no patient': '', 'their patient': other.patientId, 'an invalid id': 'nao-e-um-id' }[which]!

      // Act
      const response = await owner.billed({ ...PERIOD, patientId })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ appointments: [], total: 0 })
    })

    it.each(['summary', 'appointments'])('AC-20 · /api/billing/%s answers 401 without an access token', async (route) => {
      // Act
      const response = await request(t.app.getHttpServer()).get(`/api/billing/${route}`).query(PERIOD)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it.each(
      routes.flatMap((route) => [
        [route, 'a valid request', 200] as const,
        [route, 'an invalid period', 400] as const,
      ]),
    )('AC-22 · %s with %s logs no name or amount', async (route, _, status) => {
      // Arrange
      const owner = await psychologist('Lucas Sigiloso')
      await sessions(owner, { fee: '7531.59', notes: 'Relato sigiloso' })
      t.logger.lines.length = 0

      // Act
      const response = await owner[route](status === 200 ? PERIOD : { from: PERIOD.to, to: PERIOD.from })

      // Assert
      expect(response.status).toBe(status)
      const errorBody = status === 200 ? '' : JSON.stringify(response.body)
      for (const secret of ['Lucas Sigiloso', '7531']) expect(t.logger.lines.join('\n') + errorBody).not.toContain(secret)
    })

    it('AC-22 · the list does not carry the notes', async () => {
      // Arrange
      const owner = await psychologist()
      await sessions(owner, { notes: 'Relato sigiloso' })

      // Act
      const response = await owner.billed(PERIOD)

      // Assert
      expect(response.body.total).toBe(1)
      expect(JSON.stringify(response.body)).not.toMatch(/Relato sigiloso|notes/)
    })
  })
})
