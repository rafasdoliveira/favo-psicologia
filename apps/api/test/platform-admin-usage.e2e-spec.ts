import { addDays, addMonths, saoPauloInstant, SESSION_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { PlatformUsage } from '@favo/shared'
import request from 'supertest'
import { Prisma } from '../src/generated/prisma/client'
import { UsageService } from '../src/platform-admin/usage.service'
import { type PlatformAdmin, platformAdmin } from './support/platform-admin'
import { signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

// The two readings and the data of a test, while the other files load the database too
const TRANSACTION = { timeout: 20_000, maxWait: 10_000 }

// Besides starting the API, the setup creates an admin, with two slow password hashes; the other files run at the same time
const SETUP_TIMEOUT = 30_000

class Rollback extends Error {}

/** `YYYY-MM` of `months` before the current one, in Brasília. */
function monthBefore(months: number) {
  return addMonths(`${todayInSaoPaulo().slice(0, 7)}-01`, -months).slice(0, 7)
}

const count = (usage: PlatformUsage, month: string) => usage.appointments.find((item) => item.month === month)?.count

// SPEC-016 · See the usage numbers of the platform (needs the database from docker-compose.yml)
describe('platform admin and usage numbers', () => {
  let t: TestApp
  let admin: PlatformAdmin
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
    admin = await platformAdmin(t, created)
  }, SETUP_TIMEOUT)

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  /**
   * Reads the numbers before and after `change`, in one transaction that is undone at the end: its snapshot does not
   * see what the other test files store at the same time, so the difference is only what `change` did.
   */
  async function difference(change: (tx: Prisma.TransactionClient) => Promise<void>, now = new Date()) {
    const usage = t.app.get(UsageService)
    let result: { before: PlatformUsage; after: PlatformUsage } | undefined
    await t.prisma
      .$transaction(
        async (tx) => {
          const before = await usage.numbers(now, tx)
          await change(tx)
          result = { before, after: await usage.numbers(now, tx) }
          throw new Rollback()
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, ...TRANSACTION },
      )
      .catch((error: unknown) => {
        if (!(error instanceof Rollback)) throw error
      })
    return result!
  }

  async function account(tx: Prisma.TransactionClient, active = true) {
    const { id } = await tx.account.create({ data: { name: 'Clínica Exemplo', searchKey: 'clinica exemplo', active } })
    const patient = await tx.patient.create({
      data: { accountId: id, name: 'Maria Oliveira', sortKey: 'maria oliveira', searchKey: 'maria oliveira', birthDate: new Date('1991-05-20') },
    })
    return { accountId: id, patientId: patient.id }
  }

  function appointment(tx: Prisma.TransactionClient, owner: { accountId: string; patientId: string }, startsAt: Date, status = 'scheduled') {
    return tx.appointment.create({
      data: { ...owner, startsAt, endsAt: new Date(startsAt.getTime() + 50 * 60_000), durationMinutes: 50, type: 'session', status },
    })
  }

  it('AC-1 · counts every account and the active ones', async () => {
    // Act
    const { before, after } = await difference(async (tx) => {
      await account(tx)
      await account(tx)
      await account(tx, false)
    })

    // Assert
    expect(after.accounts - before.accounts).toBe(3)
    expect(after.activeAccounts - before.activeAccounts).toBe(2)
  })

  it('AC-2 · counts the appointments of every account in the month they started', async () => {
    // Arrange
    const twoMonthsAgo = monthBefore(2)

    // Act
    const { before, after } = await difference(async (tx) => {
      const first = await account(tx)
      const second = await account(tx)
      await appointment(tx, first, saoPauloInstant(`${twoMonthsAgo}-10`, '09:00'))
      await appointment(tx, second, saoPauloInstant(`${twoMonthsAgo}-11`, '14:00'))
      await appointment(tx, second, saoPauloInstant(`${monthBefore(1)}-03`, '10:00'))
    })

    // Assert
    expect(count(after, twoMonthsAgo)! - count(before, twoMonthsAgo)!).toBe(2)
    expect(count(after, monthBefore(1))! - count(before, monthBefore(1))!).toBe(1)
  })

  it('AC-2 · answers the last 12 months, the current one first', async () => {
    // Act
    const { after } = await difference(async () => {})

    // Assert
    expect(after.appointments.map((item) => item.month)).toEqual(Array.from({ length: 12 }, (_, index) => monthBefore(index)))
  })

  it('AC-3 · leaves out the cancelled appointments and the ones that did not start yet', async () => {
    // Arrange
    const now = new Date()
    const current = monthBefore(0)

    // Act
    const { before, after } = await difference(async (tx) => {
      const owner = await account(tx)
      await appointment(tx, owner, new Date(now.getTime() - 60 * 60_000), 'cancelled')
      await appointment(tx, owner, new Date(now.getTime() + 60_000))
      await appointment(tx, owner, new Date(now.getTime() - 60_000))
    }, now)

    // Assert
    expect(count(after, current)! - count(before, current)!).toBe(1)
  })

  it('AC-4 · an appointment at 22:30 of the last day of a month in Brasília counts in that month', async () => {
    // Arrange
    const month = monthBefore(1)
    const lastDay = addDays(`${monthBefore(0)}-01`, -1)
    const startsAt = saoPauloInstant(lastDay, '22:30')
    // Already the current month in UTC, so a count in UTC would put it there
    if (startsAt.toISOString().slice(0, 7) !== monthBefore(0)) throw new Error('22:30 of the last day is not the next month in UTC')

    // Act
    const { before, after } = await difference(async (tx) => appointment(tx, await account(tx), startsAt).then(() => undefined))

    // Assert
    expect(count(after, month)! - count(before, month)!).toBe(1)
    expect(count(after, monthBefore(0))).toBe(count(before, monthBefore(0)))
  })

  it('AC-5 · a month without appointments is there, with 0', async () => {
    // Arrange
    // Long before any data of the tests: its 12 months are all empty
    const now = saoPauloInstant('1990-06-15', '12:00')

    // Act
    const { after } = await difference(async () => {}, now)

    // Assert
    expect(after.appointments).toHaveLength(12)
    expect(after.appointments[0]).toEqual({ month: '1990-06', count: 0 })
    expect(after.appointments[11]).toEqual({ month: '1989-07', count: 0 })
    expect(after.appointments.every((item) => item.count === 0)).toBe(true)
  })

  it('AC-6 · the route answers only the fields of the contract, and is not cached', async () => {
    // Act
    const response = await admin.as('get', '/api/platform-admin/usage')

    // Assert
    expect(response.status).toBe(200)
    expect(Object.keys(response.body as object).sort((a, b) => a.localeCompare(b))).toEqual(['accounts', 'activeAccounts', 'appointments'])
    expect(response.body.appointments).toHaveLength(12)
    for (const item of response.body.appointments as object[]) expect(Object.keys(item).sort((a, b) => a.localeCompare(b))).toEqual(['count', 'month'])
    expect(response.headers['cache-control']).toBe('no-store')
  })

  it('AC-7 · refuses a psychologist', async () => {
    // Arrange
    const owner = await signedInPsychologist(t, created)

    // Act
    const response = await owner.as('get', '/api/platform-admin/usage')

    // Assert
    expect(response.status).toBe(403)
    expect(response.body).toEqual({ message: SESSION_MESSAGES.noAccess })
  })

  it('AC-7 · without a valid token, answers 401', async () => {
    // Act
    const response = await request(t.app.getHttpServer()).get('/api/platform-admin/usage').set('Authorization', 'Bearer abc')

    // Assert
    expect(response.status).toBe(401)
    expect(response.body).toEqual({ message: SESSION_MESSAGES.signInRequired })
  })
})
