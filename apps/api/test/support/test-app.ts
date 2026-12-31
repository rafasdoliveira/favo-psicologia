import { ConsoleLogger, INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { randomInt, randomUUID } from 'node:crypto'
import { AppModule } from '../../src/app.module'
import { configureApp } from '../../src/app.setup'
import { MailQueue } from '../../src/mail/mail-queue.service'
import { MailService } from '../../src/mail/mail.service'
import { PrismaService } from '../../src/prisma/prisma.service'
import { FakeMailService } from './fake-mail.service'

/** Keeps every line the API logs, to prove what never reaches the log. */
export class CapturingLogger extends ConsoleLogger {
  readonly lines: string[] = []

  protected printMessages(messages: unknown[], context?: string, logLevel?: string) {
    this.lines.push(`${logLevel} ${context} ${messages.map((m) => (m instanceof Error ? m.stack : String(m))).join(' ')}`)
  }
}

export interface TestApp {
  app: INestApplication
  mail: FakeMailService
  prisma: PrismaService
  logger: CapturingLogger
}

export async function createTestApp(): Promise<TestApp> {
  // The tests send X-Forwarded-For to act as different clients for the per-IP limits
  process.env.TRUST_PROXY = 'true'
  const mail = new FakeMailService()
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue(mail)
    .compile()
  const logger = new CapturingLogger()
  const app = moduleRef.createNestApplication({ logger })
  configureApp(app)
  // The pace of the real provider would only slow the tests down; mail-queue.service.spec.ts proves it
  app.get(MailQueue).pause = () => Promise.resolve()
  await app.init()
  return { app, mail, prisma: app.get(PrismaService), logger }
}

export function fakeEmail() {
  return `teste.${randomUUID()}@exemplo.com`
}

export function fakeCrp() {
  return `${String(randomInt(1, 25)).padStart(2, '0')}/${randomInt(100000, 1000000)}`
}

/** A made-up CPF with valid check digits. */
export function fakeCpf() {
  const digits = Array.from({ length: 9 }, () => randomInt(10))
  for (const length of [9, 10]) {
    const sum = digits.reduce((total, digit, i) => total + digit * (length + 1 - i), 0)
    digits.push(((sum * 10) % 11) % 10)
  }
  return digits.join('')
}

export function fakeIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`
}

export async function deleteUsers(prisma: PrismaService, emails: string[]) {
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { memberships: { select: { accountId: true } } },
  })
  const accountIds = users.flatMap((user) => user.memberships.map((m) => m.accountId))
  // The app never deletes anything of a clinical record either (SPEC-009, AC-22; SPEC-011, AC-22; SPEC-025, AC-24)
  await prisma.progressNoteVersion.deleteMany({ where: { progressNote: { accountId: { in: accountIds } } } })
  await prisma.progressNote.deleteMany({ where: { accountId: { in: accountIds } } })
  await prisma.anamnesisVersion.deleteMany({ where: { anamnesis: { accountId: { in: accountIds } } } })
  await prisma.anamnesis.deleteMany({ where: { accountId: { in: accountIds } } })
  const ofAccounts = { careRecord: { accountId: { in: accountIds } } }
  await prisma.documentDelivery.deleteMany({ where: { document: ofAccounts } })
  await prisma.psychologicalDocument.deleteMany({ where: ofAccounts })
  await prisma.careContract.deleteMany({ where: ofAccounts })
  await prisma.careGoals.deleteMany({ where: ofAccounts })
  await prisma.careReferral.deleteMany({ where: ofAccounts })
  await prisma.careClosing.deleteMany({ where: ofAccounts })
  await prisma.careRecord.deleteMany({ where: { accountId: { in: accountIds } } })
  await prisma.supportTicket.deleteMany({ where: { accountId: { in: accountIds } } })
  await prisma.user.deleteMany({ where: { email: { in: emails } } })
  // Patients and appointments are never deleted by the app (SPEC-004, SPEC-006); the tests remove their own before the account
  await prisma.appointment.deleteMany({ where: { accountId: { in: accountIds } } })
  await prisma.patient.deleteMany({ where: { accountId: { in: accountIds } } })
  await prisma.account.deleteMany({ where: { id: { in: accountIds } } })
}
