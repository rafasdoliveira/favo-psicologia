import { Injectable } from '@nestjs/common'
import { addDays, saoPauloInstant } from '@favo/shared'
import type { BillingAppointment, BillingList, BillingListQuery, BillingSummary, BillingSummaryQuery, Situation } from '@favo/shared'
import { isUuid } from '../common/uuid'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

/** The notes, clinical content, are not loaded (AC-22). */
const LISTED = {
  id: true,
  startsAt: true,
  endsAt: true,
  fee: true,
  status: true,
  paidOn: true,
  patient: { select: { name: true, socialName: true } },
} as const

type ListedAppointment = Prisma.AppointmentGetPayload<{ select: typeof LISTED }>

/** SPEC-008: the totals of an account by the date of the appointments. Every query is filtered by the account. */
@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(accountId: string, query: BillingSummaryQuery): Promise<BillingSummary> {
    const where = appointmentsOf(accountId, query)
    if (!where) {
      return { received: '0.00', due: '0.00', upcoming: '0.00', counts: { received: 0, due: 0, upcoming: 0 }, appointments: 0, withoutFee: 0 }
    }
    const now = new Date()
    const total = (situation: Situation) =>
      this.prisma.appointment.aggregate({ where: { AND: [where, inSituation(situation, now)] }, _sum: { fee: true }, _count: true })
    const scheduled = { ...where, status: 'scheduled' }
    const [received, due, upcoming, appointments, withoutFee] = await this.prisma.$transaction(
      [
        total('paid'),
        total('due'),
        total('upcoming'),
        this.prisma.appointment.count({ where: scheduled }),
        this.prisma.appointment.count({ where: { ...scheduled, fee: null } }),
      ],
      // One picture for the five: a payment made in between would be in two totals, or in none
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    )
    return {
      received: amount(received),
      due: amount(due),
      upcoming: amount(upcoming),
      counts: { received: received._count, due: due._count, upcoming: upcoming._count },
      appointments,
      withoutFee,
    }
  }

  async list(accountId: string, query: BillingListQuery): Promise<BillingList> {
    const { page, size, situation, order } = query
    const period = appointmentsOf(accountId, query)
    if (!period) return { appointments: [], total: 0, page, size }
    const now = new Date()
    const direction = order === 'newest' ? 'desc' : 'asc'
    const where = situation ? { AND: [period, inSituation(situation, now)] } : period
    const [appointments, total] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where,
        select: LISTED,
        orderBy: [{ startsAt: direction }, { id: direction }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.appointment.count({ where }),
    ])
    return { appointments: appointments.map((appointment) => toItem(appointment, now)), total, page, size }
  }
}

/** The appointments of the account in the days of Brasília asked for; null when the patient id cannot exist (AC-19). */
function appointmentsOf(accountId: string, { from, to, patientId }: BillingSummaryQuery) {
  if (patientId && !isUuid(patientId)) return null
  return {
    accountId,
    ...(patientId ? { patientId } : {}),
    ...(from && to ? { startsAt: { gte: saoPauloInstant(from, '00:00'), lt: saoPauloInstant(addDays(to, 1), '00:00') } } : {}),
  } satisfies Prisma.AppointmentWhereInput
}

/** The same rule as `situationOf`, for the database. */
function inSituation(situation: Situation, now: Date): Prisma.AppointmentWhereInput {
  if (situation === 'cancelled') return { status: 'cancelled' }
  const charged = { status: 'scheduled', fee: { gt: 0 } }
  if (situation === 'paid') return { ...charged, paidOn: { not: null } }
  return { ...charged, paidOn: null, startsAt: situation === 'due' ? { lte: now } : { gt: now } }
}

function situationOf(appointment: ListedAppointment, now: Date): Situation | null {
  if (appointment.status === 'cancelled') return 'cancelled'
  if (!appointment.fee?.gt(0)) return null
  if (appointment.paidOn) return 'paid'
  return appointment.startsAt <= now ? 'due' : 'upcoming'
}

function amount({ _sum }: { _sum: { fee: Prisma.Decimal | null } }) {
  return _sum.fee?.toFixed(2) ?? '0.00'
}

function toItem(appointment: ListedAppointment, now: Date): BillingAppointment {
  return {
    id: appointment.id,
    patientName: appointment.patient.socialName ?? appointment.patient.name,
    start: appointment.startsAt.toISOString(),
    end: appointment.endsAt.toISOString(),
    fee: appointment.fee?.toFixed(2) ?? null,
    situation: situationOf(appointment, now),
  }
}
