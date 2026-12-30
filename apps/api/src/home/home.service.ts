import { Injectable } from '@nestjs/common'
import { addDays, ADULT_AGE, ageOn, HOME_LIST_SIZE, HOME_NOTE_DAYS, monthPeriod, saoPauloInstant, todayInSaoPaulo } from '@favo/shared'
import type { Home, HomeNext } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const NAMES = { name: true, socialName: true } as const
/** The notes of a session, clinical content, are not loaded (AC-17). */
const SESSION = { id: true, patientId: true, startsAt: true, patient: { select: NAMES } } as const

/** Eleven reads one after the other: more than Prisma's 5 seconds on a slow database. */
const READ_TIMEOUT_MS = 15_000

type Session = Prisma.AppointmentGetPayload<{ select: typeof SESSION }>

/** SPEC-021: what needs attention now. Every query is filtered by the account. */
@Injectable()
export class HomeService {
  constructor(private readonly prisma: PrismaService) {}

  async get({ accountId, userId }: AuthContext, now = new Date()): Promise<Home> {
    const today = todayInSaoPaulo(now)
    const scheduled = { accountId, status: 'scheduled' } satisfies Prisma.AppointmentWhereInput
    const ofMonth = { ...scheduled, startsAt: days(monthPeriod(today.slice(0, 7))) }
    const paid = { ...ofMonth, fee: { gt: 0 }, paidOn: { not: null } }
    const due = { ...scheduled, fee: { gt: 0 }, paidOn: null, startsAt: { lte: now } }
    const withoutNote = {
      ...scheduled,
      startsAt: { gte: saoPauloInstant(addDays(today, -HOME_NOTE_DAYS), '00:00'), lte: now },
      progressNote: null,
      missed: null,
      // The record of a patient belongs to who started the anamnesis or the care: nobody else can write the note
      patient: { AND: [{ OR: [{ anamnesis: null }, { anamnesis: { psychologistId: userId } }] }, { OR: [{ careRecord: null }, { careRecord: { psychologistId: userId } }] }] },
    } satisfies Prisma.AppointmentWhereInput

    return this.prisma.$transaction(
      async (tx) => {
        const sessions = await tx.appointment.findMany({
          where: { ...scheduled, startsAt: days({ from: today, to: today }) },
          select: SESSION,
          orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        })
        const next = sessions.find((session) => session.startsAt > now)
        const appointments = await tx.appointment.count({ where: ofMonth })
        const upcoming = await tx.appointment.count({ where: { AND: [ofMonth, { startsAt: { gt: now } }] } })
        const received = await tx.appointment.aggregate({ where: paid, _sum: { fee: true }, _count: true })
        const debtors = await tx.appointment.groupBy({
          by: ['patientId'],
          where: due,
          _sum: { fee: true },
          _count: true,
          orderBy: [{ _sum: { fee: 'desc' } }, { patientId: 'asc' }],
        })
        const first = debtors.slice(0, HOME_LIST_SIZE)
        const names = await tx.patient.findMany({ where: { accountId, id: { in: first.map((debtor) => debtor.patientId) } }, select: { id: true, ...NAMES } })
        return {
          next: next ? await toNext(tx, accountId, next, today) : null,
          today: sessions.map((session) => ({ id: session.id, patientName: shown(session.patient), start: session.startsAt.toISOString() })),
          month: { appointments, done: appointments - upcoming, upcoming, received: amount(received._sum.fee), paid: received._count },
          due: {
            amount: amount(debtors.reduce((sum, debtor) => sum.plus(debtor._sum.fee ?? 0), new Prisma.Decimal(0))),
            appointments: debtors.reduce((sum, debtor) => sum + debtor._count, 0),
            patients: debtors.length,
            first: first.map(({ patientId, _sum }) => ({
              patientId,
              patientName: shown(names.find((patient) => patient.id === patientId)!),
              amount: amount(_sum.fee),
            })),
          },
          patients: {
            active: await tx.patient.count({ where: { accountId, active: true } }),
            incompleteAnamneses: await tx.patient.count({ where: { accountId, active: true, anamnesis: { psychologistId: userId, finishedAt: null } } }),
          },
          notes: {
            total: await tx.appointment.count({ where: withoutNote }),
            first: (
              await tx.appointment.findMany({
                where: withoutNote,
                select: SESSION,
                orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
                take: HOME_LIST_SIZE,
              })
            ).map((session) => ({
              appointmentId: session.id,
              patientId: session.patientId,
              patientName: shown(session.patient),
              start: session.startsAt.toISOString(),
            })),
          },
          reviews: await goalsToReview(tx, { accountId, userId }, today),
        }
      },
      // One picture for all: a payment made in between would be received and due at once
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: READ_TIMEOUT_MS },
    )
  }
}

/** The instants of whole days in Brasília (AC-18). */
function days({ from, to }: { from: string; to: string }) {
  return { gte: saoPauloInstant(from, '00:00'), lt: saoPauloInstant(addDays(to, 1), '00:00') }
}

function shown({ name, socialName }: { name: string; socialName: string | null }) {
  return socialName ?? name
}

function amount(value: Prisma.Decimal | null) {
  return value?.toFixed(2) ?? '0.00'
}

/** The current goals of the patients in care whose date to review came, the oldest first (SPEC-025, AC-22). */
async function goalsToReview(tx: Prisma.TransactionClient, { accountId, userId }: { accountId: string; userId: string }, today: string): Promise<Home['reviews']> {
  const until = new Date(`${today}T00:00:00Z`)
  const records = await tx.careRecord.findMany({
    where: { accountId, psychologistId: userId, patient: { active: true }, closings: { none: { resumedAt: null } }, goals: { some: { reviewOn: { lte: until } } } },
    select: { patientId: true, patient: { select: NAMES }, goals: { select: { reviewOn: true }, orderBy: { version: 'desc' }, take: 1 } },
  })
  const due = records
    .flatMap(({ patientId, patient, goals: [{ reviewOn }] }) =>
      // An earlier version may be the one whose date came
      reviewOn && reviewOn <= until ? [{ patientId, patientName: shown(patient), reviewOn: reviewOn.toISOString().slice(0, 10) }] : [],
    )
    .sort((a, b) => a.reviewOn.localeCompare(b.reviewOn) || a.patientId.localeCompare(b.patientId))
  return { total: due.length, first: due.slice(0, HOME_LIST_SIZE) }
}

async function toNext(tx: Prisma.TransactionClient, accountId: string, session: Session, today: string): Promise<HomeNext> {
  const { birthDate, guardians } = await tx.patient.findUniqueOrThrow({
    where: { id: session.patientId, accountId },
    select: { birthDate: true, guardians: { select: { name: true, relationship: true }, orderBy: { position: 'asc' }, take: 1 } },
  })
  const age = ageOn(birthDate.toISOString().slice(0, 10), today)
  return {
    appointmentId: session.id,
    patientId: session.patientId,
    patientName: shown(session.patient),
    start: session.startsAt.toISOString(),
    age,
    guardian: age < ADULT_AGE ? (guardians[0] ?? null) : null,
  }
}
