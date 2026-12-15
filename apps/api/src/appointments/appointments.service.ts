import { randomUUID } from 'node:crypto'
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  addDays,
  APPOINTMENT_MESSAGES,
  AUTH_MESSAGES,
  saoPauloInstant,
  seriesDates,
} from '@favo/shared'
import type {
  Appointment as AppointmentResponse,
  AppointmentConflict,
  AppointmentData,
  AppointmentList,
  AppointmentListQuery,
  AppointmentsCreated,
  AppointmentStatus,
  AppointmentSummary,
  AppointmentType,
} from '@favo/shared'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const WITH_PATIENT = { patient: { select: { name: true, socialName: true } } } as const
/** What the clash warning needs; the notes, clinical content, are not loaded for it. */
const CLASH_FIELDS = { id: true, startsAt: true, endsAt: true, ...WITH_PATIENT } as const

type StoredAppointment = Prisma.AppointmentGetPayload<{ include: typeof WITH_PATIENT }>

interface Session {
  start: Date
  end: Date
}

/** SPEC-005: the schedule of an account. Every query is filtered by the account. */
@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The appointments that start on the days `from` to `to` in Brasília (AC-12, AC-16). */
  async list(accountId: string, query: AppointmentListQuery): Promise<AppointmentList> {
    if (query.patientId && !UUID.test(query.patientId)) return { appointments: [] }
    const appointments = await this.prisma.appointment.findMany({
      where: {
        accountId,
        startsAt: { gte: saoPauloInstant(query.from, '00:00'), lt: saoPauloInstant(addDays(query.to, 1), '00:00') },
        ...(query.patientId ? { patientId: query.patientId } : {}),
      },
      include: WITH_PATIENT,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    })
    return { appointments: appointments.map(toSummary) }
  }

  async create(accountId: string, data: AppointmentData): Promise<AppointmentsCreated> {
    await this.requireActivePatient(accountId, data.patientId)
    const dates = data.repeat ? seriesDates(data.date, data.repeat) : [data.date]
    const sessions = dates.map((date) => {
      const start = saoPauloInstant(date, data.time)
      return { start, end: new Date(start.getTime() + data.durationMinutes * 60_000) }
    })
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
    }))
    await this.prisma.appointment.createMany({ data: rows })
    const appointments = await this.prisma.appointment.findMany({
      where: { accountId, id: { in: rows.map((row) => row.id) } },
      include: WITH_PATIENT,
      orderBy: { startsAt: 'asc' },
    })
    return { appointments: appointments.map(toSummary) }
  }

  /** Another account's appointment answers as one that does not exist (AC-20). */
  async get(accountId: string, id: string): Promise<AppointmentResponse> {
    const appointment = UUID.test(id)
      ? await this.prisma.appointment.findFirst({ where: { id, accountId }, include: WITH_PATIENT })
      : null
    if (!appointment) throw new NotFoundException({ message: APPOINTMENT_MESSAGES.notFound })
    return { ...toSummary(appointment), notes: appointment.notes }
  }

  /** Another account's patient, or one that does not exist, gets the same answer as an inactive one (AC-19). */
  private async requireActivePatient(accountId: string, patientId: string) {
    const patient = UUID.test(patientId)
      ? await this.prisma.patient.findFirst({ where: { id: patientId, accountId, active: true }, select: { id: true } })
      : null
    if (!patient) {
      throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { patientId: APPOINTMENT_MESSAGES.patient } })
    }
  }

  /** Scheduled appointments of the account that overlap a session; one ending as another starts does not (AC-7, AC-11). */
  private async rejectClashes(accountId: string, sessions: Session[]) {
    const first = sessions[0].start
    const last = sessions[sessions.length - 1].end
    const existing = await this.prisma.appointment.findMany({
      where: { accountId, status: 'scheduled', startsAt: { lt: last }, endsAt: { gt: first } },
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

function shownName(appointment: Pick<StoredAppointment, 'patient'>) {
  return appointment.patient.socialName ?? appointment.patient.name
}

function toSummary(appointment: StoredAppointment): AppointmentSummary {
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
  }
}
