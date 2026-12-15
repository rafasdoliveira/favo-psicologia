import { addDays, APPOINTMENT_MESSAGES, PAYMENT_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import request from 'supertest'
import { type Psychologist, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const NO_ID = '00000000-0000-4000-8000-000000000000'
const TODAY = todayInSaoPaulo()
const SESSION = { date: '2026-12-16', time: '14:00', fee: '180.00' }

// SPEC-007 · Set the fee and record the payment of an appointment (needs the database from docker-compose.yml)
describe('fee and payment', () => {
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

  async function scheduled(owner: Psychologist, body: object = {}) {
    const response = await owner.schedule({ ...SESSION, ...body })
    if (response.status !== 201) throw new Error(`schedule answered ${response.status}`)
    return (response.body.appointments as { id: string }[]).map((a) => a.id)
  }

  function weeklySeries(owner: Psychologist) {
    return scheduled(owner, { repeat: { frequency: 'weekly', count: 10 } })
  }

  async function stored(ids: string[]) {
    const rows = await t.prisma.appointment.findMany({ where: { id: { in: ids } } })
    return ids.map((id) => rows.find((row) => row.id === id)!)
  }

  async function fees(ids: string[]) {
    return (await stored(ids)).map((row) => row.fee?.toFixed(2) ?? null)
  }

  describe('fee', () => {
    it('AC-1 · an appointment is scheduled with its fee, pending', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.schedule(SESSION)

      // Assert
      expect(response.status).toBe(201)
      expect(response.body.appointments[0]).toMatchObject({ fee: '180.00', paymentStatus: 'pending', paidOn: null })
    })

    it('AC-2 · every session of a series gets the fee', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.schedule({ ...SESSION, repeat: { frequency: 'weekly', count: 10 } })

      // Assert
      const answered = response.body.appointments.map((a: { fee: string; paymentStatus: string }) => [a.fee, a.paymentStatus])
      expect(answered).toEqual(Array(10).fill(['180.00', 'pending']))
    })

    it('AC-3 · an appointment without a fee has it null', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner, { fee: undefined })

      // Act
      const response = await owner.get(id)

      // Assert
      expect(response.body).toMatchObject({ fee: null, paymentStatus: 'pending', paidOn: null })
    })

    it('AC-4 · changes the fee', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)

      // Act
      const response = await owner.setFee(id, { fee: '200', scope: 'this' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ changed: 1, appointment: { id, fee: '200.00', paymentStatus: 'pending' } })
      expect(await fees([id])).toEqual(['200.00'])
    })

    it('AC-5 · "following" changes the fee of the 4th to the 10th', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)

      // Act
      const response = await owner.setFee(ids[3], { fee: '200.00', scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(7)
      expect(await fees(ids)).toEqual([...Array(3).fill('180.00'), ...Array(7).fill('200.00')])
    })

    it('AC-6 · "following" leaves the paid and the cancelled ones with their fee, out of the count', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await weeklySeries(owner)
      await owner.pay(ids[5], { paidOn: TODAY }).expect(200)
      await owner.cancel(ids[7], { scope: 'this' }).expect(200)

      // Act
      const response = await owner.setFee(ids[3], { fee: '200.00', scope: 'following' })

      // Assert
      expect(response.body.changed).toBe(5)
      expect(await fees(ids)).toEqual(ids.map((_, i) => (i < 3 || i === 5 || i === 7 ? '180.00' : '200.00')))
    })

    it('AC-7 · the fee of a paid appointment is not changed', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await owner.pay(id, { paidOn: TODAY }).expect(200)

      // Act
      const response = await owner.setFee(id, { fee: '200.00', scope: 'this' })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: 'Desfaça o pagamento para alterar o valor.' })
      expect(await fees([id])).toEqual(['180.00'])
    })
  })

  describe('payment', () => {
    it('AC-9 · marks as paid with the date', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)

      // Act
      const response = await owner.pay(id, { paidOn: '2026-12-14' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id, fee: '180.00', paymentStatus: 'paid', paidOn: '2026-12-14' })
      expect((await stored([id]))[0].paidOn).toEqual(new Date('2026-12-14T00:00:00Z'))
    })

    it('AC-10 · undoes the payment', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await owner.pay(id, { paidOn: TODAY }).expect(200)

      // Act
      const response = await owner.undoPayment(id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id, paymentStatus: 'pending', paidOn: null })
    })

    it('AC-11 · an appointment that has not happened yet may be paid', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner, { date: addDays(TODAY, 30) })

      // Act
      const response = await owner.pay(id, { paidOn: TODAY })

      // Assert
      expect(response.body.paymentStatus).toBe('paid')
    })

    it.each([
      ['AC-12', undefined, 'Informe o valor antes de registrar o pagamento.'],
      ['AC-13', '0.00', 'Este atendimento não tem cobrança.'],
    ])('%s · an appointment with the fee %s is not paid', async (_, fee, message) => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner, { fee })

      // Act
      const response = await owner.pay(id, { paidOn: TODAY })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message })
      expect((await stored([id]))[0].paidOn).toBeNull()
    })

    it('AC-14 · a cancelled appointment is read as cancelled, with the payment date kept', async () => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await owner.pay(id, { paidOn: '2026-12-14' }).expect(200)
      await owner.cancel(id, { scope: 'this' }).expect(200)

      // Act
      const response = await owner.get(id)

      // Assert
      expect(response.body).toMatchObject({ paymentStatus: 'cancelled', paidOn: '2026-12-14' })
    })

    it.each(['setFee', 'pay', 'undoPayment'] as const)('AC-14 · a cancelled appointment refuses %s', async (action) => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)
      await owner.pay(id, { paidOn: '2026-12-14' }).expect(200)
      await owner.cancel(id, { scope: 'this' }).expect(200)
      const before = await stored([id])

      // Act
      const response = await owner[action](id, { fee: '200.00', scope: 'this', paidOn: TODAY })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: APPOINTMENT_MESSAGES.alreadyCancelled })
      expect(await stored([id])).toEqual(before)
    })

    it('AC-15 · the schedule carries the payment of each appointment', async () => {
      // Arrange
      const owner = await psychologist()
      const ids = await scheduled(owner, { repeat: { frequency: 'daily', count: 2 } })
      await owner.pay(ids[0], { paidOn: '2026-12-14' }).expect(200)

      // Act
      const response = await owner.list({ from: '2026-12-14', to: '2026-12-20' })

      // Assert
      expect(response.body.appointments.map((a: { paymentStatus: string }) => a.paymentStatus)).toEqual(['paid', 'pending'])
    })
  })

  describe('errors and access', () => {
    const INVALID_FEES: [string | number][] = [['-1.00'], ['100000.00'], ['180.505'], ['abc'], [180]]

    it.each(INVALID_FEES)('AC-16 · refuses to schedule with the fee %p and creates nothing', async (fee) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.schedule({ ...SESSION, fee })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ fee: PAYMENT_MESSAGES.fee })
      expect(await t.prisma.appointment.count({ where: { accountId: owner.accountId } })).toBe(0)
    })

    it.each(INVALID_FEES)('AC-16 · refuses to change the fee to %p', async (fee) => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)

      // Act
      const response = await owner.setFee(id, { fee, scope: 'this' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ fee: PAYMENT_MESSAGES.fee })
      expect(await fees([id])).toEqual(['180.00'])
    })

    it.each([[undefined], ['2026-02-30'], [addDays(TODAY, 1)]])('AC-17 · refuses the payment date %s', async (paidOn) => {
      // Arrange
      const owner = await psychologist()
      const [id] = await scheduled(owner)

      // Act
      const response = await owner.pay(id, { paidOn })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ paidOn: PAYMENT_MESSAGES.paidOn })
    })

    const cases = (['setFee', 'pay', 'undoPayment'] as const).flatMap((action) =>
      ['another account', 'an id that does not exist', 'an invalid id'].map((which) => [action, which] as const),
    )

    it.each(cases)('AC-19 · %s of %s answers 404 and changes nothing', async (action, which) => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      const theirs = await scheduled(other)
      const before = await stored(theirs)
      const id = which === 'an invalid id' ? 'nao-e-um-id' : which === 'an id that does not exist' ? NO_ID : theirs[0]

      // Act
      const response = await owner[action](id, { fee: '200.00', scope: 'following', paidOn: TODAY })

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: APPOINTMENT_MESSAGES.notFound })
      expect(await stored(theirs)).toEqual(before)
    })

    it.each([
      ['put', 'fee'],
      ['put', 'payment'],
      ['delete', 'payment'],
    ] as const)('AC-20 · answers 401 to %s %s without an access token', async (method, route) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](`/api/appointments/${NO_ID}/${route}`).send({})

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it('AC-21 · ignores a payment and an account sent when scheduling or changing the fee', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      const extra = { paymentStatus: 'paid', paidOn: TODAY, accountId: other.accountId }
      const [id] = await scheduled(owner, extra)

      // Act
      await owner.setFee(id, { ...extra, fee: '200.00', scope: 'this' }).expect(200)

      // Assert
      expect((await stored([id]))[0]).toMatchObject({ accountId: owner.accountId, paidOn: null })
    })

    it.each([
      ['invalid data', 400],
      ['another account', 404],
      ['a paid appointment', 409],
    ])('AC-23 · the error of %s carries no name, notes, fee or payment date', async (which, status) => {
      // Arrange
      const owner = await psychologist('Lucas Sigiloso')
      const [id] = await scheduled(owner, { fee: '7531.59', notes: 'Relato sigiloso' })
      await owner.pay(id, { paidOn: '2025-03-09' }).expect(200)
      const actor = which === 'another account' ? await psychologist() : owner
      t.logger.lines.length = 0

      // Act
      const answer = await actor.setFee(id, { fee: which === 'invalid data' ? '7531.591' : '7531.60', scope: 'this' })

      // Assert
      const seen = t.logger.lines.join('\n') + JSON.stringify(answer.body)
      expect(answer.status).toBe(status)
      for (const secret of ['Lucas Sigiloso', 'Relato sigiloso', '7531', '2025-03-09']) expect(seen).not.toContain(secret)
    })

    it.each([
      ['a future date', 400, '2097-03-09'],
      ['a cancelled appointment', 409, '2025-03-10'],
    ])('AC-23 · the error of paying with %s carries no name, notes, fee or payment date', async (which, status, paidOn) => {
      // Arrange
      const owner = await psychologist('Lucas Sigiloso')
      const [id] = await scheduled(owner, { fee: '7531.59', notes: 'Relato sigiloso' })
      await owner.pay(id, { paidOn: '2025-03-09' }).expect(200)
      if (which === 'a cancelled appointment') await owner.cancel(id, { scope: 'this' }).expect(200)
      t.logger.lines.length = 0

      // Act
      const answer = await owner.pay(id, { paidOn })

      // Assert
      const seen = t.logger.lines.join('\n') + JSON.stringify(answer.body)
      expect(answer.status).toBe(status)
      for (const secret of ['Lucas Sigiloso', 'Relato sigiloso', '7531', '2025-03-09', paidOn]) expect(seen).not.toContain(secret)
    })
  })
})
