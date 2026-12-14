import { AUTH_MESSAGES, PATIENT_MESSAGES, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import request from 'supertest'
import { createTestApp, deleteUsers, fakeCpf, fakeCrp, fakeEmail, fakeIp, TestApp } from './support/test-app'

const PASSWORD = 'Segura#2026'

/** A date of birth `years` years before today in São Paulo, plus `days`. */
function bornYearsAgo(years: number, days = 0) {
  const [y, m, d] = todayInSaoPaulo().split('-').map(Number)
  const date = new Date(Date.UTC(y - years, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

const ADULT = { name: 'Maria Oliveira', birthDate: bornYearsAgo(35), phone: '(11) 91234-5678' }
const GUARDIAN = { name: 'Paula Lima', relationship: 'Mãe', phone: '(11) 3456-7890' }
const CHILD = { name: 'Lucas Lima', birthDate: bornYearsAgo(9), guardians: [GUARDIAN] }

// SPEC-004 · Register patients and their guardians (needs the database from docker-compose.yml)
describe('patients', () => {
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

  function post(path: string, body: object) {
    return http().post(path).set('X-Forwarded-For', fakeIp()).send(body)
  }

  /** A confirmed psychologist with her own account, signed in. */
  async function psychologist() {
    const email = fakeEmail()
    created.push(email)
    await post('/api/auth/sign-up', {
      name: 'Ana Souza',
      crp: fakeCrp(),
      email,
      password: PASSWORD,
      acceptedTerms: true,
    }).expect(201)
    await post('/api/auth/confirm-email', { token: t.mail.lastLinkTo(email) }).expect(200)
    const signedIn = await post('/api/auth/sign-in', { email, password: PASSWORD }).expect(200)
    const token = signedIn.body.accessToken as string
    const accountId = signedIn.body.user.account.id as string
    const as = (method: 'get' | 'post' | 'put' | 'patch', path: string) =>
      http()[method](path).set('Authorization', `Bearer ${token}`)
    return {
      accountId,
      create: (body: object) => as('post', '/api/patients').send(body),
      list: (query: Record<string, string> = {}) => as('get', '/api/patients').query(query),
      get: (id: string) => as('get', `/api/patients/${id}`),
      update: (id: string, body: object) => as('put', `/api/patients/${id}`).send(body),
      setActive: (id: string, active: boolean) => as('patch', `/api/patients/${id}/status`).send({ active }),
    }
  }

  async function register(owner: Awaited<ReturnType<typeof psychologist>>, body: object = ADULT) {
    const response = await owner.create(body)
    if (response.status !== 201) throw new Error(`register answered ${response.status}`)
    return response.body.id as string
  }

  describe('register', () => {
    it('AC-1 · registers an adult as active in her account and answers 201 with the id', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.create(ADULT)

      // Assert
      expect(response.status).toBe(201)
      const stored = await t.prisma.patient.findUniqueOrThrow({ where: { id: response.body.id } })
      expect(stored).toMatchObject({ accountId: owner.accountId, name: 'Maria Oliveira', phone: '11912345678', active: true })
    })

    it('AC-2 · keeps the guardians of an underage patient in the order typed', async () => {
      // Arrange
      const owner = await psychologist()
      const second = { name: 'Carlos Lima', relationship: 'Pai', phone: '21987654321', email: 'carlos@exemplo.com' }
      const id = await register(owner, { ...CHILD, guardians: [GUARDIAN, second] })

      // Act
      const response = await owner.get(id)

      // Assert
      expect(response.body.guardians).toEqual([
        { name: 'Paula Lima', relationship: 'Mãe', phone: '1134567890', email: null },
        { name: 'Carlos Lima', relationship: 'Pai', phone: '21987654321', email: 'carlos@exemplo.com' },
      ])
    })

    it('AC-3 · shows the social name in place of the full name, keeping the full name', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await register(owner, { ...ADULT, socialName: 'Mari' })

      // Act
      const response = await owner.get(id)

      // Assert
      expect(response.body).toMatchObject({ displayName: 'Mari', name: 'Maria Oliveira', socialName: 'Mari' })
    })

    it('AC-10 · answers 400 with the field messages and saves nothing', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.create({ ...ADULT, name: 'Al', phone: '1234' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        message: AUTH_MESSAGES.invalidData,
        fields: { name: PATIENT_MESSAGES.name, phone: PATIENT_MESSAGES.phone },
      })
      expect(await t.prisma.patient.count({ where: { accountId: owner.accountId } })).toBe(0)
    })

    it('AC-11 · refuses an underage patient without a guardian', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.create({ ...CHILD, guardians: [] })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ guardians: PATIENT_MESSAGES.guardianRequired })
    })

    it('AC-12 · refuses a CPF already used by an inactive patient of the account', async () => {
      // Arrange
      const owner = await psychologist()
      const cpf = fakeCpf()
      const first = await register(owner, { ...ADULT, cpf })
      await owner.setActive(first, false).expect(200)

      // Act
      const response = await owner.create({ ...ADULT, name: 'Joana Prado', cpf })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body).toEqual({ message: PATIENT_MESSAGES.cpfTaken, fields: { cpf: PATIENT_MESSAGES.cpfTaken } })
      expect(await t.prisma.patient.count({ where: { accountId: owner.accountId } })).toBe(1)
    })

    it('AC-12 · accepts a CPF used in another psychologist\'s account', async () => {
      // Arrange
      const cpf = fakeCpf()
      await register(await psychologist(), { ...ADULT, cpf })
      const owner = await psychologist()

      // Act
      const response = await owner.create({ ...ADULT, cpf })

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-13 · two patients with the same name are two records', async () => {
      // Arrange
      const owner = await psychologist()
      await register(owner)

      // Act
      const response = await owner.create(ADULT)

      // Assert
      const list = await owner.list()
      expect(list.body.patients).toHaveLength(2)
      expect(new Set(list.body.patients.map((p: { id: string }) => p.id)).size).toBe(2)
      expect(list.body.patients.map((p: { id: string }) => p.id)).toContain(response.body.id)
    })

    it('AC-15 · ignores an account id sent in the body', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()

      // Act
      const response = await owner.create({ ...ADULT, accountId: other.accountId })

      // Assert
      const stored = await t.prisma.patient.findUniqueOrThrow({ where: { id: response.body.id } })
      expect(stored.accountId).toBe(owner.accountId)
    })
  })

  describe('list', () => {
    it('AC-4 · lists the active patients by the name shown, ignoring accents and case, with age and phone', async () => {
      // Arrange
      const owner = await psychologist()
      await register(owner, { ...ADULT, name: 'Érica Souza' })
      await register(owner, { ...ADULT, name: 'beatriz Alves', birthDate: bornYearsAgo(40) })
      await register(owner, { ...ADULT, name: 'Zuleica Prado', socialName: 'Ana' })

      // Act
      const response = await owner.list()

      // Assert
      expect(response.status).toBe(200)
      expect(response.body.patients.map((p: { displayName: string }) => p.displayName)).toEqual([
        'Ana',
        'beatriz Alves',
        'Érica Souza',
      ])
      expect(response.body.patients[1]).toMatchObject({ age: 40, phone: '11912345678', firstGuardian: null })
    })

    it('AC-4 · gives the first guardian for an underage patient without a phone', async () => {
      // Arrange
      const owner = await psychologist()
      await register(owner, CHILD)

      // Act
      const response = await owner.list()

      // Assert
      expect(response.body.patients[0]).toMatchObject({
        age: 9,
        phone: null,
        firstGuardian: { name: 'Paula Lima', phone: '1134567890' },
      })
    })

    it('AC-5 · finds by full or social name, ignoring accents and case', async () => {
      // Arrange
      const owner = await psychologist()
      await register(owner, { ...ADULT, name: 'João Prado' })
      await register(owner, { ...ADULT, name: 'Carla Dias', socialName: 'Caju' })
      await register(owner, { ...ADULT, name: 'Pedro Reis' })

      // Act
      const [byName, bySocial, none] = await Promise.all([
        owner.list({ search: 'joao' }),
        owner.list({ search: 'CAJU' }),
        owner.list({ search: 'xavier' }),
      ])

      // Assert
      expect(byName.body.patients.map((p: { name: string }) => p.name)).toEqual(['João Prado'])
      expect(bySocial.body.patients.map((p: { name: string }) => p.name)).toEqual(['Carla Dias'])
      expect(none.body).toMatchObject({ patients: [], total: 0 })
    })

    it('AC-18 · pages the list by the size asked, with the total', async () => {
      // Arrange
      const owner = await psychologist()
      for (const name of ['Ana Alves', 'Bia Borges', 'Caio Costa']) await register(owner, { ...ADULT, name })

      // Act
      const response = await owner.list({ page: '2', size: '2' })

      // Assert
      expect(response.body).toMatchObject({ total: 3, page: 2, size: 2 })
      expect(response.body.patients.map((p: { name: string }) => p.name)).toEqual(['Caio Costa'])
    })

    it('AC-19 · refuses a page size out of 1 to 100', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.list({ size: '101' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body).toEqual({ message: AUTH_MESSAGES.invalidData, fields: { size: PATIENT_MESSAGES.size } })
    })

    it('AC-19 · refuses a page that is not a whole number of at least 1', async () => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.list({ page: '0' })

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ page: PATIENT_MESSAGES.page })
    })

    it('AC-19 · answers a page past the last with no patients and the total', async () => {
      // Arrange
      const owner = await psychologist()
      await register(owner)

      // Act
      const response = await owner.list({ page: '5' })

      // Assert
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ patients: [], total: 1, page: 5 })
    })
  })

  describe('edit', () => {
    it('AC-6 · changes the data and the guardians, keeping the id and the registration date', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await register(owner, CHILD)
      const before = await owner.get(id)
      const guardian = { name: 'Rita Lima', relationship: 'Avó', phone: '11955554444' }

      // Act
      const response = await owner.update(id, { ...CHILD, name: 'Lucas Lima Souza', guardians: [guardian] })

      // Assert
      expect(response.status).toBe(200)
      const after = await owner.get(id)
      expect(after.body).toMatchObject({ id, name: 'Lucas Lima Souza', createdAt: before.body.createdAt })
      expect(after.body.guardians).toEqual([{ ...guardian, email: null }])
    })

    it('AC-13 · editing one of two patients with the same name leaves the other as it was', async () => {
      // Arrange
      const owner = await psychologist()
      const first = await register(owner)
      const second = await register(owner)

      // Act
      await owner.update(first, { ...ADULT, phone: '11900001111' })

      // Assert
      expect((await owner.get(second)).body.phone).toBe('11912345678')
    })

    it('AC-12 · refuses an edit to a CPF of another patient of the account', async () => {
      // Arrange
      const owner = await psychologist()
      const cpf = fakeCpf()
      await register(owner, { ...ADULT, cpf })
      const id = await register(owner, { ...ADULT, name: 'Joana Prado' })

      // Act
      const response = await owner.update(id, { ...ADULT, name: 'Joana Prado', cpf })

      // Assert
      expect(response.status).toBe(409)
      expect(response.body.fields).toEqual({ cpf: PATIENT_MESSAGES.cpfTaken })
    })

    it('AC-15 · ignores an account id sent in the body of an edit', async () => {
      // Arrange
      const owner = await psychologist()
      const other = await psychologist()
      const id = await register(owner)

      // Act
      await owner.update(id, { ...ADULT, accountId: other.accountId })

      // Assert
      const stored = await t.prisma.patient.findUniqueOrThrow({ where: { id } })
      expect(stored.accountId).toBe(owner.accountId)
    })
  })

  describe('status', () => {
    it('AC-7 · an inactive patient leaves the default list and keeps their data', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await register(owner, CHILD)

      // Act
      const response = await owner.setActive(id, false)

      // Assert
      expect(response.status).toBe(200)
      expect((await owner.list()).body.patients).toEqual([])
      expect((await owner.get(id)).body).toMatchObject({ active: false, guardians: [expect.objectContaining({ name: 'Paula Lima' })] })
    })

    it('AC-8 · the list with status=all shows the inactive patients too', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await register(owner)
      await register(owner, { ...ADULT, name: 'Bia Borges' })
      await owner.setActive(id, false).expect(200)

      // Act
      const response = await owner.list({ status: 'all' })

      // Assert
      expect(response.body.patients.map((p: { active: boolean }) => p.active)).toEqual([true, false])
    })

    it('AC-9 · a reactivated patient returns to the default list', async () => {
      // Arrange
      const owner = await psychologist()
      const id = await register(owner)
      await owner.setActive(id, false).expect(200)

      // Act
      const response = await owner.setActive(id, true)

      // Assert
      expect(response.status).toBe(200)
      expect((await owner.list()).body.patients.map((p: { id: string }) => p.id)).toEqual([id])
    })
  })

  describe('access', () => {
    it.each(['get', 'update', 'setActive'] as const)(
      'AC-14 · answers 404 to %s on a patient of another account, changing nothing',
      async (action) => {
        // Arrange
        const owner = await psychologist()
        const intruder = await psychologist()
        const id = await register(owner)

        // Act
        const response =
          action === 'get'
            ? await intruder.get(id)
            : action === 'update'
              ? await intruder.update(id, { ...ADULT, name: 'Outro Nome' })
              : await intruder.setActive(id, false)

        // Assert
        expect(response.status).toBe(404)
        expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
        expect((await owner.get(id)).body).toMatchObject({ name: 'Maria Oliveira', active: true })
      },
    )

    it.each(['00000000-0000-4000-8000-000000000000', 'nao-e-um-id'])('AC-14 · answers 404 to the id %s', async (id) => {
      // Arrange
      const owner = await psychologist()

      // Act
      const response = await owner.get(id)

      // Assert
      expect(response.status).toBe(404)
      expect(response.body).toEqual({ message: PATIENT_MESSAGES.notFound })
    })

    it('AC-14 · the list and the search never include another account\'s patient', async () => {
      // Arrange
      const owner = await psychologist()
      const intruder = await psychologist()
      await register(owner, { ...ADULT, name: 'Paciente Sigiloso' })

      // Act
      const response = await intruder.list({ search: 'sigiloso', status: 'all' })

      // Assert
      expect(response.body).toMatchObject({ patients: [], total: 0 })
    })

    it.each([
      ['GET', '/api/patients'],
      ['POST', '/api/patients'],
      ['GET', '/api/patients/00000000-0000-4000-8000-000000000000'],
      ['PUT', '/api/patients/00000000-0000-4000-8000-000000000000'],
      ['PATCH', '/api/patients/00000000-0000-4000-8000-000000000000/status'],
    ])('AC-16 · answers 401 to %s %s without an access token', async (method, path) => {
      // Act
      const response = await http()[method.toLowerCase() as 'get'](path).send({})

      // Assert
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
    })
  })

  it('AC-22 · no error answer or log line carries the personal data of a patient or guardian', async () => {
    // Arrange
    const owner = await psychologist()
    const intruder = await psychologist()
    const cpf = fakeCpf()
    const patient = { ...CHILD, email: 'lucas@exemplo.com', cpf, phone: '11977776666' }
    const id = await register(owner, patient)
    t.logger.lines.length = 0

    // Act
    const answers = await Promise.all([
      owner.create(patient),
      owner.create({ ...patient, guardians: [] }),
      intruder.get(id),
      intruder.update(id, patient),
    ])

    // Assert
    const text = answers.map((a) => JSON.stringify(a.body)).join('\n') + t.logger.lines.join('\n')
    for (const secret of ['Lucas Lima', 'Paula Lima', cpf, '11977776666', '1134567890', 'lucas@exemplo.com', CHILD.birthDate]) {
      expect(text).not.toContain(secret)
    }
  })
})
