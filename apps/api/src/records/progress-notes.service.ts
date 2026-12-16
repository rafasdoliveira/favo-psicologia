import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { AUTH_MESSAGES, PATIENT_MESSAGES, PROGRESS_NOTE_MESSAGES, saoPauloInstant } from '@favo/shared'
import type {
  AppointmentType,
  LinkableAppointments,
  ProgressNote as ProgressNoteResponse,
  ProgressNoteData,
  ProgressNoteList,
  ProgressNoteListQuery,
} from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Prisma, type ProgressNote } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const MAX_LINKABLE = 20

/** SPEC-011: the notes of a patient, written and read only by the psychologist who started the anamnesis. */
@Injectable()
export class ProgressNotesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(auth: AuthContext, patientId: string, { page, size }: ProgressNoteListQuery): Promise<ProgressNoteList> {
    await this.authorize(auth, patientId)
    const where = { accountId: auth.accountId, patientId, psychologistId: auth.userId }
    const [notes, total] = await this.prisma.$transaction([
      this.prisma.progressNote.findMany({
        where,
        orderBy: [{ sessionAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.progressNote.count({ where }),
    ])
    return { notes: notes.map(toResponse), total, page, size }
  }

  async write(auth: AuthContext, id: string, data: ProgressNoteData): Promise<{ note: ProgressNoteResponse; created: boolean }> {
    const { patientId, started } = await this.authorize(auth, id)
    if (!started) throw new ConflictException({ message: PROGRESS_NOTE_MESSAGES.anamnesisFirst })
    // Before the appointment: the one of a note already stored is taken by the note itself, or was cancelled since
    const stored = await this.alreadyStored(auth, patientId, data)
    if (stored) return { note: toResponse(stored), created: false }
    if (data.appointmentId) await this.requireLinkable(auth.accountId, patientId, data.appointmentId)
    try {
      const note = await this.prisma.progressNote.create({
        data: {
          id: data.id,
          accountId: auth.accountId,
          patientId,
          psychologistId: auth.userId,
          appointmentId: data.appointmentId,
          sessionAt: saoPauloInstant(data.date, data.time),
          text: data.text,
        },
      })
      return { note: toResponse(note), created: true }
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error
      // The id or the appointment was taken since it was checked, or the id is of another account: reading again tells which
      const winner = await this.alreadyStored(auth, patientId, data)
      if (winner) return { note: toResponse(winner), created: false }
      if (data.appointmentId) await this.requireLinkable(auth.accountId, patientId, data.appointmentId)
      throw alreadySaved()
    }
  }

  /** The sessions a new note can be linked to, the most recent first (AC-3). */
  async linkableAppointments(auth: AuthContext, patientId: string): Promise<LinkableAppointments> {
    await this.authorize(auth, patientId)
    const appointments = await this.prisma.appointment.findMany({
      where: { ...startedSessions(auth.accountId, patientId), progressNote: null },
      select: { id: true, startsAt: true, type: true },
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      take: MAX_LINKABLE,
    })
    return { appointments: appointments.map(({ id, startsAt, type }) => ({ id, start: startsAt.toISOString(), type: type as AppointmentType })) }
  }

  /** Another account's patient answers as one that does not exist (AC-19); another member of the account is refused (AC-20). */
  private async authorize({ accountId, userId }: AuthContext, patientId: string) {
    const patient = isUuid(patientId)
      ? await this.prisma.patient.findFirst({
          where: { id: patientId, accountId },
          select: { id: true, anamnesis: { select: { psychologistId: true } } },
        })
      : null
    if (!patient) throw new NotFoundException({ message: PATIENT_MESSAGES.notFound })
    if (patient.anamnesis && patient.anamnesis.psychologistId !== userId) {
      throw new ForbiddenException({ message: PROGRESS_NOTE_MESSAGES.notYours })
    }
    return { patientId: patient.id, started: patient.anamnesis !== null }
  }

  /** The note when this is a save repeated; another one with its id is refused (AC-11). */
  private async alreadyStored({ accountId, userId }: AuthContext, patientId: string, data: ProgressNoteData) {
    const stored = await this.prisma.progressNote.findFirst({ where: { id: data.id, accountId } })
    if (!stored) return null
    const same =
      stored.patientId === patientId &&
      stored.psychologistId === userId &&
      stored.appointmentId === data.appointmentId &&
      stored.sessionAt.getTime() === saoPauloInstant(data.date, data.time).getTime() &&
      stored.text === data.text
    if (!same) throw alreadySaved()
    return stored
  }

  /** The same answer for an appointment of another patient or account, not started, cancelled or unknown (AC-9). */
  private async requireLinkable(accountId: string, patientId: string, id: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, ...startedSessions(accountId, patientId) },
      select: { progressNote: { select: { id: true } } },
    })
    if (!appointment) {
      throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { appointmentId: PROGRESS_NOTE_MESSAGES.appointment } })
    }
    if (appointment.progressNote) throw new ConflictException({ message: PROGRESS_NOTE_MESSAGES.appointmentTaken })
  }
}

function startedSessions(accountId: string, patientId: string) {
  return { accountId, patientId, status: 'scheduled', startsAt: { lte: new Date() } }
}

function alreadySaved() {
  return new ConflictException({ message: PROGRESS_NOTE_MESSAGES.alreadySaved })
}

function toResponse({ id, sessionAt, text, appointmentId }: ProgressNote): ProgressNoteResponse {
  return { id, sessionAt: sessionAt.toISOString(), text, appointmentId }
}
