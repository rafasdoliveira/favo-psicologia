import { randomUUID } from 'node:crypto'
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  addDays,
  APPOINTMENT_MESSAGES,
  AUTH_MESSAGES,
  MISSED_MESSAGES,
  saoPauloInstant,
  seriesDates,
  shiftLike,
} from '@favo/shared'
import type {
  Appointment as AppointmentResponse,
  AppointmentChangeData,
  AppointmentChanged,
  AppointmentConflict,
  AppointmentData,
  AppointmentList,
  AppointmentListQuery,
  AppointmentsCreated,
  AppointmentStatus,
  AppointmentSummary,
  AppointmentType,
  ChangeScope,
  MissedKind,
  PaymentStatus,
} from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { type Session, ScheduleBlocksService } from './schedule-blocks.service'

const PATIENT_NAMES = { patient: { select: { name: true, socialName: true } } } as const
/** With the answers to its reminders, one for each time it had (SPEC-031). */
const WITH_PATIENT = {
  // Whose the record is and whose the note is, to tell only her about it (SPEC-011, AC-20; SPEC-023, AC-29)
  patient: { select: { name: true, socialName: true, anamnesis: { select: { psychologistId: true } }, careRecord: { select: { psychologistId: true } } } },
  progressNote: { select: { id: true, psychologistId: true } },
  reminders: { select: { startsAt: true, answer: true }, where: { answer: { not: null } } },
} as const
/** And if the receipt was issued (SPEC-029). */
const WITH_RECEIPT = { ...WITH_PATIENT, receipt: { select: { issuedAt: true } } } as const
/** What the clash warning needs; the notes, clinical content, are not loaded for it. */
const CLASH_FIELDS = { id: true, startsAt: true, endsAt: true, ...PATIENT_NAMES } as const

type StoredAppointment = Prisma.AppointmentGetPayload<{ include: typeof WITH_PATIENT }>
type AppointmentWithReceipt = Prisma.AppointmentGetPayload<{ include: typeof WITH_RECEIPT }>

/** A change of a whole series, up to 104 sessions, is one transaction: more than Prisma's 5 seconds on a slow database. */
const CHANGE_TIMEOUT_MS = 20_000
/** Reading the series again is enough unless its sessions keep being changed at the same moment. */
const CHANGE_ATTEMPTS = 3

/** Rolls a change of a series back, to read it again. */
class FollowingChanged extends Error {}

/** SPEC-005 and SPEC-006: the schedule of an account. Every query is filtered by the account. */
@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: ScheduleBlocksService,
  ) {}

  /** The appointments that start on the days `from` to `to` in Brasília (AC-12, AC-16). */
  async list({ accountId, userId }: AuthContext, query: AppointmentListQuery): Promise<AppointmentList> {
    if (query.patientId && !isUuid(query.patientId)) return { appointments: [] }
    const appointments = await this.prisma.appointment.findMany({
      where: {
        accountId,
        startsAt: { gte: saoPauloInstant(query.from, '00:00'), lt: saoPauloInstant(addDays(query.to, 1), '00:00') },
        ...(query.patientId ? { patientId: query.patientId } : {}),
      },
      include: WITH_PATIENT,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    })
    return { appointments: appointments.map((appointment) => toSummary(appointment, userId)) }
  }

  async create({ accountId, userId }: AuthContext, data: AppointmentData): Promise<AppointmentsCreated> {
    await this.requireActivePatient(accountId, data.patientId)
    const dates = data.repeat ? seriesDates(data.date, data.repeat) : [data.date]
    const asked = dates.map((date) => {
      const start = saoPauloInstant(date, data.time)
      return { start, end: new Date(start.getTime() + data.durationMinutes * 60_000) }
    })
    const sessions = await this.blocks.allowed(accountId, asked, { skipBlocked: Boolean(data.repeat && data.skipBlocked) })
    // The check and the insert are not one transaction: two requests at the same moment may both pass, which
    // only skips a warning the psychologist could have dismissed (AC-8); nothing she did not choose is lost
    if (!data.allowOverlap) await this.rejectClashes(accountId, sessions)

    const seriesId = data.repeat ? randomUUID() : null
    const rows = sessions.map((session) => ({
      id: randomUUID(),
      accountId,
      patientId: data.patientId,
      seriesId,
      startsAt: session.start,
      endsAt: session.end,
      durationMinutes: data.durationMinutes,
      type: data.type,
      notes: data.notes,
      fee: data.fee,
    }))
    await this.prisma.appointment.createMany({ data: rows })
    const appointments = await this.prisma.appointment.findMany({
      where: { accountId, id: { in: rows.map((row) => row.id) } },
      include: WITH_PATIENT,
      orderBy: { startsAt: 'asc' },
    })
    return { appointments: appointments.map((appointment) => toSummary(appointment, userId)) }
  }

  /** Another account's appointment answers as one that does not exist (AC-20). */
  async get({ accountId, userId }: AuthContext, id: string): Promise<AppointmentResponse> {
    const appointment = await this.find(accountId, id)
    const followingReceiptsIssued = appointment.seriesId
      ? await this.prisma.appointment.count({ where: { ...followingOf(appointment, appointment.seriesId), receipt: { issuedAt: { not: null } } } })
      : 0
    return toResponse(appointment, userId, followingReceiptsIssued)
  }

  /** Changes one appointment, or it and the following ones of its series (SPEC-006, AC-1 to AC-4). */
  async change(auth: AuthContext, id: string, data: AppointmentChangeData): Promise<AppointmentChanged> {
    for (let attempt = 1; attempt <= CHANGE_ATTEMPTS; attempt++) {
      const changed = await this.tryChange(auth.accountId, id, data)
      if (changed !== null) return { appointment: await this.get(auth, id), changed }
    }
    throw outdated()
  }

  /** How many were changed; null, with nothing changed, when a following one was changed since it was read (#44). */
  private async tryChange(accountId: string, id: string, data: AppointmentChangeData): Promise<number | null> {
    const target = await this.findChangeable(accountId, id)
    if (target.revision !== data.revision) throw outdated()
    const start = saoPauloInstant(data.date, data.time)
    const moved = start.getTime() !== target.startsAt.getTime()
    const resized = data.durationMinutes !== target.durationMinutes
    // The following ones get only what was changed here: what each one has of its own, such as its notes, stays
    const details = {
      ...(data.type === target.type ? {} : { type: data.type }),
      ...(data.notes === target.notes ? {} : { notes: data.notes }),
    }
    // Nothing to change, nothing to pass on: counting the following ones would say they were updated
    const differs = moved || resized || Object.keys(details).length > 0
    const appointments = [target, ...(data.scope === 'following' && differs ? await this.findFollowing(target) : [])]
    const changes = appointments.map((appointment) => {
      const startsAt = moved ? shiftLike(appointment.startsAt, target.startsAt, start) : appointment.startsAt
      const durationMinutes = resized ? data.durationMinutes : appointment.durationMinutes
      return { id: appointment.id, revision: appointment.revision, startsAt, endsAt: new Date(startsAt.getTime() + durationMinutes * 60_000), durationMinutes, ...details }
    })
    if (moved || resized) {
      const sessions = changes.map((change) => ({ start: change.startsAt, end: change.endsAt }))
      await this.blocks.allowed(accountId, sessions)
      if (!data.allowOverlap) {
        await this.rejectClashes(
          accountId,
          sessions,
          changes.map((change) => change.id),
        )
      }
    }

    return this.prisma.$transaction(
      async (tx) => {
        let count = 0
        for (const { id: changeId, revision, ...values } of changes) {
          // One cancelled since it was read is not changed (AC-7, AC-8), and one changed since then is not overwritten
          const result = await tx.appointment.updateMany({
            where: { id: changeId, accountId, status: 'scheduled', missed: null, revision },
            data: { ...values, ...(differs ? { revision: { increment: 1 } } : {}) },
          })
          if (result.count === 0) {
            const cancelled = await tx.appointment.count({ where: { id: changeId, accountId, status: 'cancelled' } })
            if (changeId === target.id) throw cancelled ? alreadyCancelled() : outdated()
            if (!cancelled) throw new FollowingChanged()
          }
          count += result.count
        }
        // The reminders were about another time: the session gets a new one, even if it goes back to that time, and the
        // links of these only stop the reminders (SPEC-031, AC-9)
        if (moved) await tx.reminder.updateMany({ where: { accountId, appointmentId: { in: changes.map((change) => change.id) } }, data: { startsAt: null } })
        return count
      },
      { timeout: CHANGE_TIMEOUT_MS },
    ).catch((error: unknown) => {
      if (error instanceof FollowingChanged) return null
      throw error
    })
  }

  /** Cancels one appointment, or it and the following ones of its series; nothing is deleted (SPEC-006, AC-5). */
  async cancel(auth: AuthContext, id: string, scope: ChangeScope): Promise<AppointmentChanged> {
    const { accountId } = auth
    const target = await this.findChangeable(accountId, id)
    const changed = await this.prisma.$transaction(async (tx) => {
      const cancellation = { status: 'cancelled', cancelledAt: new Date() }
      const { count } = await tx.appointment.updateMany({ where: { id: target.id, accountId, status: 'scheduled', missed: null }, data: cancellation })
      if (count === 0) throw alreadyCancelled()
      if (scope === 'this' || !target.seriesId) return count
      const following = await tx.appointment.updateMany({ where: followingOf(target, target.seriesId), data: cancellation })
      return count + following.count
    })
    return { appointment: await this.get(auth, target.id), changed }
  }

  private async find(accountId: string, id: string) {
    const appointment = isUuid(id)
      ? await this.prisma.appointment.findFirst({ where: { id, accountId }, include: WITH_RECEIPT })
      : null
    if (!appointment) throw new NotFoundException({ message: APPOINTMENT_MESSAGES.notFound })
    return appointment
  }

  /** The appointment, or the 404 or 409 that says why it cannot be changed. */
  async findScheduled(accountId: string, id: string) {
    const appointment = await this.find(accountId, id)
    if (appointment.status === 'cancelled') throw alreadyCancelled()
    return appointment
  }

  /** A missed session is history: the miss is undone before it is rescheduled or cancelled (SPEC-025, AC-15). */
  private async findChangeable(accountId: string, id: string) {
    const appointment = await this.findScheduled(accountId, id)
    if (appointment.missed) throw new ConflictException({ message: MISSED_MESSAGES.undoFirst })
    return appointment
  }

  private async findFollowing(target: StoredAppointment) {
    if (!target.seriesId) return []
    return this.prisma.appointment.findMany({
      where: followingOf(target, target.seriesId),
      select: { id: true, revision: true, startsAt: true, durationMinutes: true },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    })
  }

  /** Another account's patient, or one that does not exist, gets the same answer as an inactive one (AC-19). */
  private async requireActivePatient(accountId: string, patientId: string) {
    const patient = isUuid(patientId)
      ? await this.prisma.patient.findFirst({ where: { id: patientId, accountId, active: true }, select: { id: true } })
      : null
    if (!patient) {
      throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { patientId: APPOINTMENT_MESSAGES.patient } })
    }
  }

  /**
   * Scheduled appointments of the account that overlap a session; one ending as another starts does not (AC-7,
   * AC-11). The ones in `ignored` are being moved themselves. `sessions` come sorted by the start.
   */
  private async rejectClashes(accountId: string, sessions: Session[], ignored: string[] = []) {
    const first = sessions[0].start
    const last = new Date(Math.max(...sessions.map((session) => session.end.getTime())))
    const existing = await this.prisma.appointment.findMany({
      where: { accountId, status: 'scheduled', startsAt: { lt: last }, endsAt: { gt: first }, id: { notIn: ignored } },
      select: CLASH_FIELDS,
      orderBy: { startsAt: 'asc' },
    })
    const conflicts: AppointmentConflict[] = sessions.flatMap((session) =>
      existing
        .filter((other) => other.startsAt < session.end && other.endsAt > session.start)
        .map((other) => ({
          start: session.start.toISOString(),
          appointment: {
            id: other.id,
            start: other.startsAt.toISOString(),
            end: other.endsAt.toISOString(),
            patientName: shownName(other),
          },
        })),
    )
    if (conflicts.length) throw new ConflictException({ message: APPOINTMENT_MESSAGES.overlap, conflicts })
  }
}

/** The scheduled appointments of the series that start after this one (SPEC-006), without the missed ones (SPEC-025). */
export function followingOf(target: StoredAppointment, seriesId: string) {
  return { accountId: target.accountId, seriesId, status: 'scheduled', missed: null, startsAt: { gt: target.startsAt } }
}

function alreadyCancelled() {
  return new ConflictException({ message: APPOINTMENT_MESSAGES.alreadyCancelled })
}

function outdated() {
  return new ConflictException({ message: APPOINTMENT_MESSAGES.outdated })
}

function toResponse(appointment: AppointmentWithReceipt, userId: string, followingReceiptsIssued: number): AppointmentResponse {
  const { notes, revision, progressNote, receipt } = appointment
  return {
    ...toSummary(appointment, userId),
    notes,
    revision,
    progressNoteId: progressNote?.psychologistId === userId ? progressNote.id : null,
    receiptIssued: Boolean(receipt?.issuedAt),
    followingReceiptsIssued,
  }
}

function shownName(appointment: { patient: { name: string; socialName: string | null } }) {
  return appointment.patient.socialName ?? appointment.patient.name
}

function toSummary(appointment: StoredAppointment, userId: string): AppointmentSummary {
  return {
    id: appointment.id,
    patientId: appointment.patientId,
    patientName: shownName(appointment),
    start: appointment.startsAt.toISOString(),
    end: appointment.endsAt.toISOString(),
    durationMinutes: appointment.durationMinutes,
    type: appointment.type as AppointmentType,
    status: appointment.status as AppointmentStatus,
    seriesId: appointment.seriesId,
    fee: appointment.fee?.toFixed(2) ?? null,
    paymentStatus: paymentStatus(appointment),
    paidOn: appointment.paidOn?.toISOString().slice(0, 10) ?? null,
    // The answer was about a time: a session moved has none (SPEC-031, AC-16)
    reminderAnswer: appointment.reminders.find(({ startsAt }) => startsAt?.getTime() === appointment.startsAt.getTime())?.answer ?? null,
    missed: appointment.missed as MissedKind | null,
    needsNote: needsNote(appointment, userId),
  }
}

/** The same rule as the start page: the record belongs to who started it, and nobody else writes nor hears of its notes. */
function needsNote({ status, missed, progressNote, patient }: StoredAppointment, userId: string) {
  const another = [patient.anamnesis, patient.careRecord].some((record) => record && record.psychologistId !== userId)
  return status === 'scheduled' && !missed && !progressNote && !another
}

/** A cancelled appointment is not paid nor pending, whatever was recorded (SPEC-007, AC-14). */
function paymentStatus(appointment: Pick<StoredAppointment, 'status' | 'paidOn'>): PaymentStatus {
  if (appointment.status === 'cancelled') return 'cancelled'
  return appointment.paidOn ? 'paid' : 'pending'
}
