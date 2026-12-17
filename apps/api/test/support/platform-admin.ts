import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import request from 'supertest'
import { PasswordResetService } from '../../src/auth/password-reset.service'
import { fakeEmail, fakeIp, TestApp } from './test-app'

const GUIDE = readFileSync(join(__dirname, '../../../../docs/platform-admin.md'), 'utf8')

/** Runs a statement of docs/platform-admin.md as it is written there, for this person. */
export async function runFromGuide(t: TestApp, statement: 'INSERT' | 'UPDATE', email: string, name = 'Rita Alves') {
  const sql = [...GUIDE.matchAll(/```sql\n([\s\S]*?)```/g)].map((match) => match[1]).find((text) => text.startsWith(statement))
  if (!sql) throw new Error(`No ${statement} in docs/platform-admin.md`)
  return t.prisma.$executeRawUnsafe(sql.replaceAll('admin@exemplo.com', email).replaceAll('Nome da pessoa', name))
}

export function post(t: TestApp, path: string, body: object) {
  return request(t.app.getHttpServer()).post(path).set('X-Forwarded-For', fakeIp()).send(body)
}

/** A platform admin as the guide creates one, with the password made through "Esqueci minha senha"; `created` gets the e-mail. */
export async function platformAdmin(t: TestApp, created: string[]) {
  const email = fakeEmail()
  const password = `Aa1#${randomUUID()}`
  created.push(email)
  await runFromGuide(t, 'INSERT', email)
  await createPassword(t, email, password)
  return { email, password, ...(await signIn(t, email, password)) }
}

export async function createPassword(t: TestApp, email: string, password: string) {
  await post(t, '/api/auth/forgot-password', { email }).expect(200)
  await t.app.get(PasswordResetService).whenIdle()
  const token = t.mail.lastLinkTo(email, 'reset-password')
  await post(t, '/api/auth/reset-password', { token, password, confirmation: password }).expect(200)
}

export async function signIn(t: TestApp, email: string, password: string) {
  const response = await post(t, '/api/auth/sign-in', { email, password }).expect(200)
  const token = response.body.accessToken as string
  const as = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) =>
    request(t.app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`)
  return {
    userId: response.body.user.id as string,
    user: response.body.user as unknown,
    cookie: response.headers['set-cookie'][0].split(';')[0],
    as,
    accounts: (query: Record<string, string> = {}) => as('get', '/api/platform-admin/accounts').query(query),
    setActive: (id: string, active: unknown) => as('put', `/api/platform-admin/accounts/${id}/active`).send({ active }),
    tickets: (query: Record<string, string> = {}) => as('get', '/api/platform-admin/tickets').query(query),
    ticket: (id: string) => as('get', `/api/platform-admin/tickets/${id}`),
    answer: (id: string, body: object) => as('post', `/api/platform-admin/tickets/${id}/answers`).send(body),
    close: (id: string, body: object) => as('post', `/api/platform-admin/tickets/${id}/close`).send(body),
  }
}

export type PlatformAdmin = Awaited<ReturnType<typeof platformAdmin>>
