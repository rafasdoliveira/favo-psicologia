import { addDays, AUTH_MESSAGES, monthPeriod, PATIENT_MESSAGES, RECEIPT_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { ReceiptFile, ReceiptList } from '@favo/shared'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { registerMinor, registerPatient } from './support/minors'
import { platformAdmin } from './support/platform-admin'
import { memberToken, type Psychologist, scheduledIds, signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, fakeCpf, TestApp } from './support/test-app'

const TODAY = todayInSaoPaulo()
/** A month of a year that is over, whatever the day the tests run. */
const YEAR = Number(TODAY.slice(0, 4)) - 1
const DECEMBER = monthPeriod(`${YEAR}-12`)
const DESCRIPTION = 'Atendimento psicológico'

interface Payment {
  patientId?: string
  /** The day of the session. */
  date?: string
  time?: string
  fee?: string | null
  paidOn?: string | null
}

// SPEC-029 · Prepare the receipts for Receita Saúde (needs the database from docker-compose.yml)
describe('receipts', () => {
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

  const saveFiscalData = (owner: Psychologist, body: object) => owner.as('put', '/api/account/fiscal-data').send(body)
  const list = (owner: Psychologist, query: Record<string, string> = {}) => owner.as('get', '/api/receipts').query({ ...DECEMBER, ...query })
  const payer = (owner: Psychologist, id: string) => owner.as('get', `/api/receipts/${id}/payer`)
  const choosePayer = (owner: Psychologist, id: string, body: object) =>
    owner.as('put', `/api/receipts/${id}/payer`).send({ payerId: null, patientCpf: fakeCpf(), useForNext: true, ...body })
  const preview = (owner: Psychologist) => owner.as('get', '/api/receipts/files/preview').query(DECEMBER)
  const prepare = (owner: Psychologist, body: object = {}) => owner.as('post', '/api/receipts/files').send({ ...DECEMBER, description: DESCRIPTION, ...body })
  const content = (owner: Psychologist, id: string) => owner.as('get', `/api/receipts/files/${id}/content`).buffer().parse(bytes)
  const confirm = (owner: Psychologist, id: string) => owner.as('post', `/api/receipts/files/${id}/confirmation`)

  /** Schedules and pays; gives the id of the appointment. */
  async function paid(owner: Psychologist, { paidOn = `${YEAR}-12-10`, ...session }: Payment = {}) {
    const [id] = await scheduledIds(owner, { date: `${YEAR}-12-10`, time: '10:00', fee: '180.00', allowOverlap: true, ...session })
    if (paidOn) await owner.pay(id, { paidOn }).expect(200)
    return id
  }

  /** A psychologist who may prepare files, with a patient who has a CPF. */
  async function issuer() {
    const owner = await psychologist()
    const cpf = fakeCpf()
    const patientCpf = fakeCpf()
    await saveFiscalData(owner, { taxRegime: 'individual', cpf }).expect(200)
    const patientId = await registerPatient(owner, { name: 'Beatriz Sampaio', cpf: patientCpf })
    return { owner, cpf, patientCpf, patientId }
  }

  /** A file with one payment of 180.00 made on 10/12. */
  async function withFile() {
    const who = await issuer()
    const appointmentId = await paid(who.owner, { patientId: who.patientId })
    const file = (await prepare(who.owner).expect(201)).body as ReceiptFile
    return { ...who, appointmentId, file }
  }

  const situations = async (owner: Psychologist) => ((await list(owner).expect(200)).body as ReceiptList).receipts.map((receipt) => receipt.situation)

  describe('fiscal data', () => {
    it('AC-1 · is empty at first', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.as('get', '/api/account/fiscal-data')

      // Assert
      expect(response.body).toEqual({ taxRegime: null, cpf: null })
    })

    it('AC-1 · saves how she attends and her CPF', async () => {
      // Arrange
      const owner = await psychologist()
      const cpf = fakeCpf()

      // Act
      const response = await saveFiscalData(owner, { taxRegime: 'individual', cpf })

      // Assert
      expect(response.status).toBe(200)
      expect((await owner.as('get', '/api/account/fiscal-data')).body).toEqual({ taxRegime: 'individual', cpf })
    })

    it('AC-2 · refuses an individual without a valid CPF and saves nothing', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await saveFiscalData(owner, { taxRegime: 'individual', cpf: '111.111.111-11' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ cpf: RECEIPT_MESSAGES.cpf })
      expect(await t.prisma.fiscalData.count({ where: { userId: owner.userId } })).toBe(0)
    })

    it('AC-2 · erases the CPF of who starts to attend through a company', async () => {
      // Arrange
      const { owner, cpf } = await issuer()

      // Act
      const response = await saveFiscalData(owner, { taxRegime: 'company', cpf })

      // Assert
      expect(response.body).toEqual({ taxRegime: 'company', cpf: null })
      expect((await t.prisma.fiscalData.findUniqueOrThrow({ where: { userId: owner.userId } })).cpf).toBeNull()
    })
  })

  describe('list', () => {
    it('AC-4 · has the payments made in the period, whatever the day of the session, the newest first', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      const early = await paid(owner, { patientId, date: `${YEAR}-11-20`, paidOn: `${YEAR}-12-01` })
      const late = await paid(owner, { patientId, date: `${YEAR + 1}-01-05`, paidOn: `${YEAR}-12-31` })
      await paid(owner, { patientId, paidOn: `${YEAR}-11-30` })
      await paid(owner, { patientId, paidOn: `${YEAR + 1}-01-01` })

      // Act
      const response = await list(owner)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.receipts).toEqual([
        { appointmentId: late, paidOn: `${YEAR}-12-31`, patientName: 'Beatriz Sampaio', payer: null, amount: '180.00', situation: 'ready' },
        { appointmentId: early, paidOn: `${YEAR}-12-01`, patientName: 'Beatriz Sampaio', payer: null, amount: '180.00', situation: 'ready' },
      ])
    })

    it('AC-5 · adds up each situation exactly', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      await paid(owner, { patientId, fee: '0.10' })
      await prepare(owner).then((file) => confirm(owner, file.body.id as string).expect(200))
      await paid(owner, { patientId, fee: '0.10' })
      await paid(owner, { patientId, fee: '0.20' })
      await paid(owner, { fee: '150.50' })

      // Act
      const response = await list(owner)

      // Assert
      expect(response.body.totals).toEqual({
        ready: { amount: '0.30', payments: 2 },
        missing_cpf: { amount: '150.50', payments: 1 },
        issued: { amount: '0.10', payments: 1 },
      })
    })

    it('AC-6 · leaves out what is not paid, has no charge or was cancelled', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      await paid(owner, { patientId, paidOn: null })
      await paid(owner, { patientId, fee: '0.00', paidOn: null })
      await paid(owner, { patientId }).then((id) => owner.cancel(id, { scope: 'this' }).expect(200))

      // Act
      const response = await list(owner)

      // Assert
      expect(response.body).toMatchObject({ receipts: [], total: 0, totals: { ready: { amount: '0.00', payments: 0 } } })
    })

    it('AC-7 · filters by situation without changing the totals', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      await paid(owner, { patientId })
      const missing = await paid(owner)

      // Act
      const response = await list(owner, { situation: 'missing_cpf' })

      // Assert
      expect(response.body.receipts.map((receipt: { appointmentId: string }) => receipt.appointmentId)).toEqual([missing])
      expect(response.body).toMatchObject({ total: 1, totals: { ready: { payments: 1 }, missing_cpf: { payments: 1 } } })
    })

    it('AC-7 · gives one page at a time', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      const oldest = await paid(owner, { patientId, paidOn: `${YEAR}-12-01` })
      await paid(owner, { patientId, paidOn: `${YEAR}-12-02` })
      await paid(owner, { patientId, paidOn: `${YEAR}-12-03` })

      // Act
      const response = await list(owner, { page: '2', size: '2' })

      // Assert
      expect(response.body).toMatchObject({ total: 3, page: 2, size: 2, receipts: [{ appointmentId: oldest }] })
    })
  })

  describe('who pays', () => {
    it('AC-10 · the first guardian pays for a minor, whose CPF is missing', async () => {
      // Arrange
      const { owner } = await issuer()
      const minor = await registerMinor(owner, { cpf: fakeCpf() })
      await paid(owner, { patientId: minor.id })

      // Act
      const response = await list(owner)

      // Assert
      expect(response.body.receipts).toMatchObject([
        { patientName: 'Theo Albuquerque', payer: { name: 'Regina Albuquerque', relationship: 'Mãe' }, situation: 'missing_cpf' },
      ])
    })

    it('AC-10 · who paid after turning 18 pays for themselves', async () => {
      // Arrange
      const { owner } = await issuer()
      const guardians = [{ name: 'Regina Albuquerque', relationship: 'Mãe', phone: '11912345678' }]
      const patientId = await registerPatient(owner, { cpf: fakeCpf(), birthDate: `${YEAR - 18}-12-10`, guardians })
      await paid(owner, { patientId, paidOn: `${YEAR}-12-09` })
      await paid(owner, { patientId, paidOn: `${YEAR}-12-10` })

      // Act
      const response = await list(owner)

      // Assert
      expect((response.body as ReceiptList).receipts.map((receipt) => receipt.payer?.name ?? null)).toEqual([null, 'Regina Albuquerque'])
    })

    it('AC-11 · gives who may pay and the CPFs already known', async () => {
      // Arrange
      const { owner } = await issuer()
      const cpf = fakeCpf()
      const minor = await registerMinor(owner, { cpf })
      const id = await paid(owner, { patientId: minor.id })

      // Act
      const response = await payer(owner, id)

      // Assert
      expect(response.status).toBe(200)
      const [guardian] = response.body.guardians
      expect(response.body).toMatchObject({ patientName: 'Theo Albuquerque', patientCpf: cpf, payerId: guardian.id })
      expect(guardian).toMatchObject({ name: 'Regina Albuquerque', relationship: 'Mãe', cpf: null })
    })

    it('AC-11 · with the two CPFs, the payment becomes ready', async () => {
      // Arrange
      const { owner } = await issuer()
      const minor = await registerMinor(owner)
      const id = await paid(owner, { patientId: minor.id })
      const [guardian] = (await payer(owner, id)).body.guardians
      const [payerCpf, patientCpf] = [fakeCpf(), fakeCpf()]

      // Act
      const response = await choosePayer(owner, id, { payerId: guardian.id, payerCpf, patientCpf })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ patientCpf, payerId: guardian.id, guardians: [{ cpf: payerCpf }] })
      expect(await situations(owner)).toEqual(['ready'])
    })

    it('AC-12 · the payer is used in the other payments of the patient, even after the registration is saved again', async () => {
      // Arrange
      const { owner } = await issuer()
      const minor = await registerMinor(owner)
      const id = await paid(owner, { patientId: minor.id })
      await paid(owner, { patientId: minor.id, paidOn: `${YEAR}-12-20` })
      const [guardian] = (await payer(owner, id)).body.guardians
      await choosePayer(owner, id, { payerId: guardian.id, payerCpf: fakeCpf() }).expect(200)
      const { body: patient } = await owner.as('get', `/api/patients/${minor.id}`)

      // Act
      await owner.as('put', `/api/patients/${minor.id}`).send(patient).expect(200)

      // Assert
      expect(await situations(owner)).toEqual(['ready', 'ready'])
      expect((await payer(owner, id)).body.payerId).toEqual(expect.any(String))
    })

    it('AC-12 · unchecked, the payer is only of this payment, and the CPF of the patient of all', async () => {
      // Arrange
      const { owner } = await issuer()
      const minor = await registerMinor(owner)
      const id = await paid(owner, { patientId: minor.id })
      await paid(owner, { patientId: minor.id, paidOn: `${YEAR}-12-20` })
      const [guardian] = (await payer(owner, id)).body.guardians
      const patientCpf = fakeCpf()

      // Act
      await choosePayer(owner, id, { payerId: guardian.id, payerCpf: fakeCpf(), patientCpf, useForNext: false }).expect(200)

      // Assert
      expect(await situations(owner)).toEqual(['missing_cpf', 'ready'])
      expect((await owner.as('get', `/api/patients/${minor.id}`)).body.cpf).toBe(patientCpf)
    })

    it('AC-13 · refuses the CPF of another patient and saves nothing', async () => {
      // Arrange
      const { owner, patientCpf } = await issuer()
      const minor = await registerMinor(owner)
      const id = await paid(owner, { patientId: minor.id })
      const [guardian] = (await payer(owner, id)).body.guardians

      // Act
      const response = await choosePayer(owner, id, { payerId: guardian.id, payerCpf: fakeCpf(), patientCpf })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PATIENT_MESSAGES.cpfTaken, fields: { patientCpf: PATIENT_MESSAGES.cpfTaken } })
      expect((await payer(owner, id)).body.guardians[0].cpf).toBeNull()
    })

    it('AC-13 · refuses the guardian of another patient', async () => {
      // Arrange
      const { owner } = await issuer()
      const [minor, other] = [await registerMinor(owner), await registerMinor(owner)]
      const id = await paid(owner, { patientId: minor.id })
      const { guardians } = await t.prisma.patient.findUniqueOrThrow({ where: { id: other.id }, include: { guardians: true } })

      // Act
      const response = await choosePayer(owner, id, { payerId: guardians[0].id, payerCpf: fakeCpf() })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { payerId: RECEIPT_MESSAGES.payer } })
    })

    it('AC-14 · refuses to change the payer of a receipt already issued', async () => {
      // Arrange
      const { owner, file, appointmentId } = await withFile()
      await confirm(owner, file.id).expect(200)

      // Act
      const response = await choosePayer(owner, appointmentId, {})

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: RECEIPT_MESSAGES.issued })
    })
  })

  describe('file', () => {
    it('AC-15 · tells what goes in the file and what stays out', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      await paid(owner, { patientId, fee: '180.00', paidOn: `${YEAR}-12-22` })
      await paid(owner, { patientId, fee: '120.50', paidOn: `${YEAR}-12-30` })
      const minor = await registerMinor(owner, { cpf: fakeCpf() })
      await paid(owner, { patientId: minor.id, paidOn: `${YEAR}-12-23` })

      // Act
      const response = await preview(owner)

      // Assert
      expect(response.body).toEqual({
        receipts: 2,
        amount: '300.50',
        firstDay: `${YEAR}-12-22`,
        lastDay: `${YEAR}-12-30`,
        leftOut: [{ patientName: 'Theo Albuquerque', paidOn: `${YEAR}-12-23`, missing: ['payer'] }],
        professional: { name: 'Ana Souza', crp: expect.any(String) as string, hasCpf: true },
      })
    })

    it('AC-16 · writes a line per payment ready, the oldest first, as in the official layout', async () => {
      // Arrange
      const { owner, cpf, patientCpf, patientId } = await issuer()
      await paid(owner, { patientId, fee: '1250.50', paidOn: `${YEAR}-12-20` })
      const minorCpf = fakeCpf()
      const minor = await registerMinor(owner, { cpf: minorCpf })
      const id = await paid(owner, { patientId: minor.id, paidOn: `${YEAR}-12-05` })
      const payerCpf = fakeCpf()
      const [guardian] = (await payer(owner, id)).body.guardians
      await choosePayer(owner, id, { payerId: guardian.id, payerCpf, patientCpf: minorCpf }).expect(200)
      await paid(owner)
      const file = (await prepare(owner).expect(201)).body as ReceiptFile

      // Act
      const response = await content(owner, file.id)

      // Assert
      expect(file).toEqual({ id: file.id, ...DECEMBER, fileName: `recibos-dezembro-${YEAR}.csv`, receipts: 2, amount: '1430.50', confirmed: false })
      expect(response.headers['content-disposition']).toBe(`attachment; filename="recibos-dezembro-${YEAR}.csv"`)
      expect((response.body as Buffer).toString('latin1')).toBe(
        [
          `05/12/${YEAR};R01.001.001;255;180,00;;${DESCRIPTION};PF;${payerCpf};${minorCpf};;;;;S;${cpf};`,
          `20/12/${YEAR};R01.001.001;255;1250,50;;${DESCRIPTION};PF;${patientCpf};${patientCpf};;;;;S;${cpf};`,
          '',
        ].join('\r\n'),
      )
    })

    it('AC-16 · names the file of another period by its days', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      await paid(owner, { patientId })

      // Act
      const response = await prepare(owner, { to: `${YEAR}-12-15` })

      // Assert
      expect(response.body.fileName).toBe(`recibos-${YEAR}-12-01-a-${YEAR}-12-15.csv`)
    })

    it('AC-17 · refuses a description that would break the file', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      await paid(owner, { patientId })

      // Act
      const response = await prepare(owner, { description: 'Sessão; avulsa' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ description: RECEIPT_MESSAGES.description })
    })

    it.each([
      ['AC-18 · without her own CPF', null, RECEIPT_MESSAGES.ownCpf],
      ['AC-3 · of who attends through a company', { taxRegime: 'company' }, RECEIPT_MESSAGES.company],
    ])('%s, refuses the file', async (_who, fiscalData, message) => {
      // Arrange
      const owner = await psychologist()
      if (fiscalData) await saveFiscalData(owner, fiscalData).expect(200)
      await paid(owner, { patientId: await registerPatient(owner, { cpf: fakeCpf() }) })

      // Act
      const response = await prepare(owner)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message })
    })

    it('AC-19 · refuses a file without a payment ready', async () => {
      // Arrange
      const { owner } = await issuer()
      await paid(owner)

      // Act
      const response = await prepare(owner)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: RECEIPT_MESSAGES.noneReady })
    })

    it('AC-19 · refuses payments of two years in the same file', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      await paid(owner, { patientId, paidOn: `${YEAR - 1}-12-31` })
      await paid(owner, { patientId, paidOn: `${YEAR}-01-01` })

      // Act
      const response = await prepare(owner, { from: `${YEAR - 1}-12-01`, to: `${YEAR}-01-31` })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: RECEIPT_MESSAGES.oneYear })
    })

    it('AC-19 · refuses over 1,000 payments', async () => {
      // Arrange
      const { owner, patientId } = await issuer()
      const start = new Date(`${YEAR}-12-10T13:00:00Z`)
      const row = { accountId: owner.accountId, patientId, startsAt: start, endsAt: start, durationMinutes: 50, type: 'session', fee: '1.00', paidOn: new Date(`${YEAR}-12-10`) }
      await t.prisma.appointment.createMany({ data: Array.from({ length: 1001 }, () => row) })

      // Act
      const response = await prepare(owner)

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: RECEIPT_MESSAGES.tooMany })
    })

    it('AC-20 · downloads the same content again after a CPF was changed', async () => {
      // Arrange
      const { owner, file, appointmentId } = await withFile()
      const before = (await content(owner, file.id)).body as Buffer
      await choosePayer(owner, appointmentId, { patientCpf: fakeCpf() }).expect(200)

      // Act
      const response = await content(owner, file.id)

      // Assert
      expect(response.body).toEqual(before)
    })

    it('AC-21 · tells of a file still to be imported, until it is confirmed', async () => {
      // Arrange
      const { owner, file } = await withFile()
      const before = (await list(owner)).body as ReceiptList

      // Act
      await confirm(owner, file.id).expect(200)

      // Assert
      expect(before.waiting).toEqual({ id: file.id, receipts: 1 })
      expect((await list(owner)).body.waiting).toBeNull()
    })
  })

  describe('issued', () => {
    it('AC-22 · marks the payments of the file, and only them, as issued', async () => {
      // Arrange
      const { owner, file, patientId } = await withFile()
      await paid(owner, { patientId, paidOn: `${YEAR}-12-28` })

      // Act
      const response = await confirm(owner, file.id)

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ issued: 1 })
      expect(await situations(owner)).toEqual(['ready', 'issued'])
    })

    it('AC-22 · confirming twice changes nothing', async () => {
      // Arrange
      const { owner, file } = await withFile()
      await confirm(owner, file.id).expect(200)

      // Act
      const response = await confirm(owner, file.id)

      // Assert
      expect(response.body).toEqual({ issued: 1 })
    })

    it('AC-22 · does not mark a payment undone or with another date since the file was made', async () => {
      // Arrange
      const { owner, appointmentId, patientId } = await withFile()
      const moved = await paid(owner, { patientId, paidOn: `${YEAR}-12-28` })
      const file = (await prepare(owner).expect(201)).body as ReceiptFile
      await owner.undoPayment(appointmentId).expect(200)
      await owner.pay(moved, { paidOn: `${YEAR}-12-29` }).expect(200)

      // Act
      const response = await confirm(owner, file.id)

      // Assert
      expect(response.body).toEqual({ issued: 0 })
      expect(await situations(owner)).toEqual(['ready'])
    })

    it('AC-22 · keeps who paid as it was in the file', async () => {
      // Arrange
      const { owner } = await issuer()
      const minor = await registerMinor(owner)
      const id = await paid(owner, { patientId: minor.id })
      const [guardian] = (await payer(owner, id)).body.guardians
      await choosePayer(owner, id, { payerId: guardian.id, payerCpf: fakeCpf() }).expect(200)
      const file = (await prepare(owner).expect(201)).body as ReceiptFile
      const later = await paid(owner, { patientId: minor.id, paidOn: `${YEAR}-12-28` })
      const patientCpf = (await payer(owner, later)).body.patientCpf as string
      await choosePayer(owner, later, { payerId: null, patientCpf }).expect(200)

      // Act
      await confirm(owner, file.id).expect(200)

      // Assert
      expect((await list(owner)).body.receipts).toMatchObject([
        { appointmentId: later, payer: null },
        { appointmentId: id, payer: { name: 'Regina Albuquerque' }, situation: 'issued' },
      ])
    })

    it('AC-23 · the appointment tells that its receipt was issued, until the payment is undone', async () => {
      // Arrange
      const { owner, file, appointmentId } = await withFile()
      await confirm(owner, file.id).expect(200)
      const issued = (await owner.get(appointmentId)).body as { receiptIssued: boolean }

      // Act
      const response = await owner.undoPayment(appointmentId)

      // Assert
      expect(issued.receiptIssued).toBe(true)
      expect(response.body.receiptIssued).toBe(false)
      await owner.pay(appointmentId, { paidOn: `${YEAR}-12-10` }).expect(200)
      expect(await situations(owner)).toEqual(['ready'])
    })
  })

  describe('what an issued receipt asks for', () => {
    async function issued() {
      const file = await withFile()
      await confirm(file.owner, file.file.id).expect(200)
      return file
    }

    it('AC-23 · refuses another date of payment, which would no longer be the one of the receipt', async () => {
      // Arrange
      const { owner, appointmentId } = await issued()

      // Act
      const response = await owner.pay(appointmentId, { paidOn: `${YEAR}-12-11` })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: RECEIPT_MESSAGES.undoToChangeDate })
      expect((await owner.get(appointmentId)).body).toMatchObject({ paidOn: `${YEAR}-12-10`, receiptIssued: true })
    })

    it('AC-23 · accepts the same date again', async () => {
      // Arrange
      const { owner, appointmentId } = await issued()

      // Act
      const response = await owner.pay(appointmentId, { paidOn: `${YEAR}-12-10` })

      // Assert
      expect(response.status).toBe(200)
    })

    /** Three weeks of sessions to come, the last two paid in advance and with the receipt issued. */
    async function paidAhead() {
      const { owner, patientId } = await issuer()
      const day = addDays(TODAY, 7)
      const ids = await scheduledIds(owner, { patientId, date: day, time: '10:00', fee: '180.00', repeat: { frequency: 'weekly', count: 3 } })
      for (const id of ids.slice(1)) {
        await owner.pay(id, { paidOn: TODAY }).expect(200)
        await t.prisma.receipt.create({ data: { appointmentId: id, accountId: owner.accountId, issuedAt: new Date() } })
      }
      return { owner, ids, day }
    }

    it('AC-23 · an appointment tells how many of the following ones have a receipt issued', async () => {
      // Arrange
      const { owner, ids } = await paidAhead()

      // Act
      const response = await owner.get(ids[0])

      // Assert
      expect(response.body).toMatchObject({ receiptIssued: false, followingReceiptsIssued: 2 })
    })

    it('AC-23 · the sessions inside a block tell if their receipt was issued', async () => {
      // Arrange
      const { owner, day } = await paidAhead()
      const period = { reason: 'vacation', from: day, to: addDays(day, 7), startTime: null, endTime: null, weekly: false }

      // Act
      const response = await owner.as('post', '/api/schedule-blocks/preview').send(period)

      // Assert
      expect((response.body.sessions as { receiptIssued: boolean }[]).map((session) => session.receiptIssued)).toEqual([false, true])
    })
  })

  describe('access', () => {
    it('AC-24 · only the owner of the account sees what a file would have, prepares it and confirms it', async () => {
      // Arrange
      const { owner, file } = await withFile()
      const colleague = await psychologist()
      await saveFiscalData(colleague, { taxRegime: 'individual', cpf: fakeCpf() }).expect(200)
      await t.prisma.membership.create({ data: { userId: colleague.userId, accountId: owner.accountId, role: 'member' } })
      const token = memberToken(t, owner, colleague)
      const http = request(t.app.getHttpServer())

      // Act
      const responses = [
        await http.get('/api/receipts/files/preview').query(DECEMBER).set('Authorization', `Bearer ${token}`),
        await http.post('/api/receipts/files').send({ ...DECEMBER, description: DESCRIPTION }).set('Authorization', `Bearer ${token}`),
        await http.post(`/api/receipts/files/${file.id}/confirmation`).set('Authorization', `Bearer ${token}`),
      ]

      // Assert
      expect(responses.map(({ status, body }) => [status, body])).toEqual(Array(3).fill([403, { message: RECEIPT_MESSAGES.ownerOnly }]))
      expect(await t.prisma.receiptFile.count({ where: { accountId: owner.accountId } })).toBe(1)
      expect(await situations(owner)).toEqual(['ready'])
    })

    it('AC-24 · never lists the payments of another account', async () => {
      // Arrange
      await withFile()
      const stranger = await psychologist()

      // Act
      const response = await list(stranger)

      // Assert
      expect(response.body).toMatchObject({ receipts: [], total: 0, waiting: null })
    })

    it.each([
      ['get', '/payer', 'appointment', RECEIPT_MESSAGES.notFound],
      ['put', '/payer', 'appointment', RECEIPT_MESSAGES.notFound],
      ['get', '', 'file', RECEIPT_MESSAGES.fileNotFound],
      ['get', '/content', 'file', RECEIPT_MESSAGES.fileNotFound],
      ['post', '/confirmation', 'file', RECEIPT_MESSAGES.fileNotFound],
    ] as const)('AC-24 · %s %s of the %s of another account answers 404', async (method, path, what, message) => {
      // Arrange
      const { file, appointmentId } = await withFile()
      const stranger = await psychologist()
      const url = what === 'file' ? `/api/receipts/files/${file.id}${path}` : `/api/receipts/${appointmentId}${path}`

      // Act
      const response = await stranger.as(method, url).send({ payerId: null, patientCpf: fakeCpf(), useForNext: true })

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message })
    })

    it('AC-24 · the file of a person is not of a colleague of the same account', async () => {
      // Arrange
      const { owner, file } = await withFile()
      const colleague = await psychologist()
      await t.prisma.membership.create({ data: { userId: colleague.userId, accountId: owner.accountId, role: 'member' } })
      const token = memberToken(t, owner, colleague)

      // Act
      const response = await request(t.app.getHttpServer()).get(`/api/receipts/files/${file.id}/content`).set('Authorization', `Bearer ${token}`)

      // Assert
      expect(response.status).toBe(404)
    })

    it.each(['nao-e-um-id', randomUUID()])('AC-24 · the id %s answers 404', async (id) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const responses = await Promise.all([payer(owner, id), confirm(owner, id)])

      // Assert
      expect(responses.map((response) => response.status)).toEqual([404, 404])
    })

    const ROUTES = [
      ['get', '/api/account/fiscal-data'],
      ['put', '/api/account/fiscal-data'],
      ['get', '/api/receipts'],
      ['get', `/api/receipts/${randomUUID()}/payer`],
      ['put', `/api/receipts/${randomUUID()}/payer`],
      ['get', '/api/receipts/files/preview'],
      ['post', '/api/receipts/files'],
      ['get', `/api/receipts/files/${randomUUID()}`],
      ['get', `/api/receipts/files/${randomUUID()}/content`],
      ['post', `/api/receipts/files/${randomUUID()}/confirmation`],
    ] as const

    it.each(ROUTES)('AC-25 · %s %s answers 401 without a token', async (method, path) => {
      // Act
      const response = await request(t.app.getHttpServer())[method](path)

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })

    it('AC-25 · the platform admin gets 403 in every route', async () => {
      // Arrange
      const admin = await platformAdmin(t, created)

      // Act
      const responses = await Promise.all(ROUTES.map(([method, path]) => admin.as(method, path)))

      // Assert
      expect(responses.map((response) => response.status)).toEqual(ROUTES.map(() => 403))
    })

    it('AC-26 · logs no name, CPF or amount, and the browser keeps no copy of the file', async () => {
      // Arrange
      const { owner, cpf, patientCpf, file } = await withFile()
      await choosePayer(owner, randomUUID(), { patientCpf })
      await list(owner, { from: addDays(TODAY, 1), to: TODAY })

      // Act
      const response = await content(owner, file.id)

      // Assert
      const log = t.logger.lines.join('\n')
      for (const secret of [cpf, patientCpf, 'Beatriz', '180.00', '180,00']) expect(log).not.toContain(secret)
      expect((response.body as Buffer).toString('latin1')).not.toContain('Beatriz')
      expect(response.headers['cache-control']).toBe('no-store')
    })
  })
})

/** The file as bytes: supertest would read it as UTF-8. */
function bytes(response: request.Response, done: (error: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = []
  const stream = response as unknown as NodeJS.ReadableStream
  stream.on('data', (chunk: Buffer) => chunks.push(chunk))
  stream.on('end', () => done(null, Buffer.concat(chunks)))
}
