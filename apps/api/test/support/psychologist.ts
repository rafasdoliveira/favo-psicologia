import { todayInSaoPaulo } from '@favo/shared'
import { JwtService } from '@nestjs/jwt'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { ACCESS_TOKEN_TYPE } from '../../src/auth/session.service'
import { fakeCrp, fakeEmail, fakeIp, TestApp } from './test-app'

const ADULT_BIRTH = `${Number(todayInSaoPaulo().slice(0, 4)) - 35}-05-20`

/** A confirmed psychologist with her own account, signed in, and one active patient; `created` gets her e-mail. */
export async function signedInPsychologist(t: TestApp, created: string[], patientName = 'Maria Oliveira') {
  const http = () => request(t.app.getHttpServer())
  const post = (path: string, body: object) => http().post(path).set('X-Forwarded-For', fakeIp()).send(body)
  const email = fakeEmail()
  const password = `Aa1#${randomUUID()}`
  created.push(email)
  await post('/api/auth/sign-up', { name: 'Ana Souza', crp: fakeCrp(), email, password, acceptedTerms: true, features: { seesPatients: true, subletsRooms: false } }).expect(201)
  await post('/api/auth/confirm-email', { token: t.mail.lastLinkTo(email) }).expect(200)
  const signedIn = await post('/api/auth/sign-in', { email, password }).expect(200)
  const token = signedIn.body.accessToken as string
  const accountId = signedIn.body.user.account.id as string
  const as = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) => http()[method](path).set('Authorization', `Bearer ${token}`)
  const addPatient = async (name: string) => {
    const response = await as('post', '/api/patients').send({ name, birthDate: ADULT_BIRTH, phone: '11912345678' })
    if (response.status !== 201) throw new Error(`patient answered ${response.status}`)
    return response.body.id as string
  }
  const patientId = await addPatient(patientName)
  return {
    userId: signedIn.body.user.id as string,
    accountId,
    patientId,
    as,
    addPatient,
    addChild: async () => {
      const birthDate = `${Number(todayInSaoPaulo().slice(0, 4)) - 9}-05-20`
      const guardians = [{ name: 'Paula Lima', relationship: 'Mãe', phone: '11912345678' }]
      const response = await as('post', '/api/patients').send({ name: 'Lucas Lima', birthDate, guardians }).expect(201)
      return response.body.id as string
    },
    deactivate: (id: string) => as('patch', `/api/patients/${id}/status`).send({ active: false }),
    schedule: (body: object) => as('post', '/api/appointments').send({ patientId, ...body }),
    list: (query: Record<string, string>) => as('get', '/api/appointments').query(query),
    get: (id: string) => as('get', `/api/appointments/${id}`),
    change: (id: string, body: object) => as('put', `/api/appointments/${id}`).send(body),
    cancel: (id: string, body?: object) => as('post', `/api/appointments/${id}/cancel`).send(body),
    setFee: (id: string, body: object) => as('put', `/api/appointments/${id}/fee`).send(body),
    pay: (id: string, body: object) => as('put', `/api/appointments/${id}/payment`).send(body),
    undoPayment: (id: string) => as('delete', `/api/appointments/${id}/payment`),
    summary: (query: Record<string, string>) => as('get', '/api/billing/summary').query(query),
    anamnesis: (id = patientId) => as('get', `/api/patients/${id}/anamnesis`),
    saveAnamnesis: (body: object, id = patientId) => as('put', `/api/patients/${id}/anamnesis`).send(body),
    correctAnamnesis: (body: object, id = patientId) => as('post', `/api/patients/${id}/anamnesis/corrections`).send(body),
    anamnesisVersions: (id = patientId) => as('get', `/api/patients/${id}/anamnesis/versions`),
    anamnesisVersion: (number: number | string, id = patientId) => as('get', `/api/patients/${id}/anamnesis/versions/${number}`),
    onAnamnesisVersion: (method: 'put' | 'patch' | 'delete', number: number) => as(method, `/api/patients/${patientId}/anamnesis/versions/${number}`),
    deleteAnamnesis: () => as('delete', `/api/patients/${patientId}/anamnesis`),
    progressNotes: (id = patientId, query: Record<string, string> = {}) => as('get', `/api/patients/${id}/progress-notes`).query(query),
    writeNote: (body: object, id = patientId) => as('post', `/api/patients/${id}/progress-notes`).send(body),
    linkableAppointments: (id = patientId) => as('get', `/api/patients/${id}/progress-notes/appointments`),
    progressNote: (noteId: string, id = patientId) => as('get', `/api/patients/${id}/progress-notes/${noteId}`),
    correctNote: (noteId: string, body: object, id = patientId) => as('post', `/api/patients/${id}/progress-notes/${noteId}/corrections`).send(body),
    noteVersions: (noteId: string, id = patientId) => as('get', `/api/patients/${id}/progress-notes/${noteId}/versions`),
    deleteNote: (noteId: string) => as('delete', `/api/patients/${patientId}/progress-notes/${noteId}`),
    tickets: (query: Record<string, string> = {}) => as('get', '/api/support-tickets').query(query),
    openTicket: (body: object) => as('post', '/api/support-tickets').send(body),
    ticket: (id: string) => as('get', `/api/support-tickets/${id}`),
    /** As another message, unless `body` has the id of one already sent. */
    replyToTicket: (id: string, body: object) => as('post', `/api/support-tickets/${id}/replies`).send({ id: randomUUID(), ...body }),
    closeTicket: (id: string, lastMessageId: string) => as('post', `/api/support-tickets/${id}/close`).send({ lastMessageId }),
    billed: (query: Record<string, string>) => as('get', '/api/billing/appointments').query(query),
  }
}

export type Psychologist = Awaited<ReturnType<typeof signedInPsychologist>>

/** What the sign-in gives to `colleague` as another member of the account of `owner`. */
export function memberToken(t: TestApp, owner: Psychologist, colleague: Psychologist) {
  return t.app
    .get(JwtService, { strict: false })
    .sign({ sub: colleague.userId, acc: owner.accountId, sid: randomUUID(), typ: ACCESS_TOKEN_TYPE })
}

/** Schedules and gives the ids of the appointments, in the order of the series. */
export async function scheduledIds(owner: Psychologist, body: object) {
  const response = await owner.schedule(body)
  if (response.status !== 201) throw new Error(`schedule answered ${response.status}`)
  return (response.body.appointments as { id: string }[]).map((appointment) => appointment.id)
}

/** The appointments with these ids as stored, in the order of the ids. */
export async function storedAppointments(t: TestApp, ids: string[]) {
  const rows = await t.prisma.appointment.findMany({ where: { id: { in: ids } } })
  return ids.map((id) => rows.find((row) => row.id === id)!)
}
