import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { AUTH_MESSAGES, PATIENT_MESSAGES, PROGRESS_NOTE_MESSAGES, saoPauloInstant, saoPauloParts } from '@favo/shared'
import type {
  AppointmentType,
  LinkableAppointments,
  ProgressNote as ProgressNoteResponse,
  ProgressNoteCorrectionData,
  ProgressNoteData,
  ProgressNoteList,
  ProgressNoteListQuery,
  ProgressNoteVersion,
  ProgressNoteVersionList,
} from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Prisma, type ProgressNote } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const MAX_LINKABLE = 20

/** SPEC-011 and SPEC-012: the notes of a patient, written and read only by the psychologist who started the anamnesis. */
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
    if (data.appointmentId) await this.requireLinkable(auth.accountId, patientId, data.appointmentId, data.id)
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
      if (!isTaken(error)) throw error
      // The id or the appointment was taken since it was checked, or the id is of another account: reading again tells which
      const winner = await this.alreadyStored(auth, patientId, data)
      if (winner) return { note: toResponse(winner), created: false }
      if (data.appointmentId) await this.requireLinkable(auth.accountId, patientId, data.appointmentId, data.id)
      throw alreadySaved()
    }
  }

  async get(auth: AuthContext, patientId: string, noteId: string): Promise<ProgressNoteResponse> {
    return toResponse(await this.find(auth, patientId, noteId))
  }

  /** What is replaced stays as it was, in a version of its own (SPEC-012, AC-1, AC-2). */
  async correct(auth: AuthContext, id: string, noteId: string, data: ProgressNoteCorrectionData): Promise<ProgressNoteResponse> {
    const stored = await this.find(auth, id, noteId)
    if (stored.version !== data.version) throw outdated()
    if (sameContent(stored, data)) throw new BadRequestException({ message: PROGRESS_NOTE_MESSAGES.unchanged })
    // The one it already has stays accepted, even cancelled or moved to the future since (AC-6)
    if (data.appointmentId && data.appointmentId !== stored.appointmentId) {
      await this.requireLinkable(auth.accountId, stored.patientId, data.appointmentId, stored.id)
    }
    const now = new Date()
    try {
      return await this.prisma.$transaction(async (tx) => {
        // The version is checked again by the update itself: of two corrections at once, only one finds it
        const [updated] = await tx.progressNote.updateManyAndReturn({
          where: { id: stored.id, accountId: auth.accountId, version: stored.version },
          data: {
            sessionAt: saoPauloInstant(data.date, data.time),
            text: data.text,
            appointmentId: data.appointmentId,
            correctedAt: now,
            version: { increment: 1 },
          },
        })
        if (!updated) throw outdated()
        await tx.progressNoteVersion.create({
          data: {
            progressNoteId: stored.id,
            number: stored.version,
            appointmentId: stored.appointmentId,
            sessionAt: stored.sessionAt,
            text: stored.text,
            savedAt: savedAt(stored),
            replacedAt: now,
          },
        })
        return toResponse(updated)
      })
    } catch (error) {
      // Another note got the appointment since it was checked
      if (isTaken(error)) throw appointmentTaken()
      throw error
    }
  }

  async versions(auth: AuthContext, patientId: string, noteId: string): Promise<ProgressNoteVersionList> {
    const stored = await this.find(auth, patientId, noteId)
    const replaced = await this.prisma.progressNoteVersion.findMany({
      // Not the ones of a correction made since the line above, which would repeat the current one
      where: { progressNoteId: stored.id, number: { lt: stored.version } },
      orderBy: { number: 'desc' },
    })
    const current = { ...stored, number: stored.version, savedAt: savedAt(stored), replacedAt: null }
    return { versions: [current, ...replaced].map(toVersion) }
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

  private async find(auth: AuthContext, id: string, noteId: string) {
    const { patientId } = await this.authorize(auth, id)
    const note = isUuid(noteId)
      ? await this.prisma.progressNote.findFirst({
          where: { id: noteId, accountId: auth.accountId, patientId, psychologistId: auth.userId },
        })
      : null
    if (!note) throw new NotFoundException({ message: PROGRESS_NOTE_MESSAGES.notFound })
    return note
  }

  /** The note when this is a save repeated; another one with its id is refused (AC-11). */
  private async alreadyStored({ accountId, userId }: AuthContext, patientId: string, data: ProgressNoteData) {
    const stored = await this.prisma.progressNote.findFirst({ where: { id: data.id, accountId } })
    if (!stored) return null
    const same = stored.patientId === patientId && stored.psychologistId === userId && sameContent(stored, data)
    if (!same) throw alreadySaved()
    return stored
  }

  /** The same answer for an appointment of another patient or account, not started, cancelled or unknown (AC-9). */
  private async requireLinkable(accountId: string, patientId: string, id: string, noteId: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, ...startedSessions(accountId, patientId) },
      select: { progressNote: { select: { id: true } } },
    })
    if (!appointment) {
      throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { appointmentId: PROGRESS_NOTE_MESSAGES.appointment } })
    }
    // The note itself may have been stored since it was looked for: the same save sent twice at once
    if (appointment.progressNote && appointment.progressNote.id !== noteId) throw appointmentTaken()
  }
}

/** A missed session had nothing to write about (SPEC-025, AC-15). */
function startedSessions(accountId: string, patientId: string) {
  return { accountId, patientId, status: 'scheduled', missed: null, startsAt: { lte: new Date() } }
}

function sameContent(stored: ProgressNote, data: Pick<ProgressNoteData, 'date' | 'time' | 'text' | 'appointmentId'>) {
  return (
    stored.appointmentId === data.appointmentId &&
    stored.sessionAt.getTime() === saoPauloInstant(data.date, data.time).getTime() &&
    stored.text === data.text
  )
}

/** When the current version was saved: the last correction or, without one, the writing. */
function savedAt(stored: ProgressNote) {
  return stored.correctedAt ?? stored.createdAt
}

/** A unique value, such as the appointment of a note, is already in another row. */
function isTaken(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

function appointmentTaken() {
  return new ConflictException({ message: PROGRESS_NOTE_MESSAGES.appointmentTaken })
}

function outdated() {
  return new ConflictException({ message: PROGRESS_NOTE_MESSAGES.outdated })
}

function alreadySaved() {
  return new ConflictException({ message: PROGRESS_NOTE_MESSAGES.alreadySaved })
}

function toResponse({ id, sessionAt, text, appointmentId, version, correctedAt }: ProgressNote): ProgressNoteResponse {
  return { id, sessionAt: sessionAt.toISOString(), text, appointmentId, version, correctedAt: correctedAt?.toISOString() ?? null }
}

interface VersionRow {
  number: number
  sessionAt: Date
  text: string
  appointmentId: string | null
  savedAt: Date
  replacedAt: Date | null
}

function toVersion({ number, sessionAt, text, appointmentId, savedAt: saved, replacedAt }: VersionRow): ProgressNoteVersion {
  return {
    number,
    ...saoPauloParts(sessionAt),
    text,
    appointmentId,
    savedAt: saved.toISOString(),
    replacedAt: replacedAt?.toISOString() ?? null,
  }
}
