import { Injectable, NotFoundException } from '@nestjs/common'
import { REMINDER_MESSAGES, saoPauloParts } from '@favo/shared'
import type { DeclinedReminderList, ReminderAnswerData, ReminderLink } from '@favo/shared'
import { ScheduleSettingsService } from '../appointments/schedule-settings.service'
import { hashToken } from '../auth/tokens'
import { isUuid } from '../common/uuid'
import { isMinor } from '../patients/recipient'
import { PrismaService } from '../prisma/prisma.service'

/** SPEC-031: what who received a reminder does with its links, and what the psychologist sees of it. */
@Injectable()
export class RemindersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: ScheduleSettingsService,
  ) {}

  /** The time and who with: nothing of the patient, since who has the link may be anybody (AC-13). */
  async read(token: string): Promise<ReminderLink> {
    const { accountId, answer, appointment } = await this.findCurrent(token)
    return {
      start: appointment.startsAt.toISOString(),
      durationMinutes: appointment.durationMinutes,
      professionalName: await this.settings.professionalName(accountId),
      answer,
    }
  }

  async answer({ token, answer }: ReminderAnswerData): Promise<ReminderLink> {
    const { id } = await this.findCurrent(token)
    await this.prisma.reminder.update({ where: { id }, data: { answer, answeredAt: new Date(), answerSeenAt: null } })
    return this.read(token)
  }

  /** Works after the session too, and does not say if they were already stopped (AC-18). */
  async stop(token: string) {
    const reminder = await this.prisma.reminder.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { appointment: { select: { patientId: true } } },
    })
    if (!reminder) throw invalidLink()
    await this.prisma.patient.update({ where: { id: reminder.appointment.patientId }, data: { remindersAcceptedAt: null } })
  }

  /** Who said they are not coming to a session still to come, and she has not seen (AC-17). */
  async declined(accountId: string): Promise<DeclinedReminderList> {
    const reminders = await this.prisma.reminder.findMany({
      where: { accountId, answer: 'declined', answerSeenAt: null, startsAt: { gt: new Date() }, appointment: { status: 'scheduled' } },
      select: {
        id: true,
        startsAt: true,
        appointment: { select: { id: true, startsAt: true, patient: { select: { name: true, socialName: true, birthDate: true } } } },
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    })
    return {
      reminders: reminders
        .filter(({ startsAt, appointment }) => startsAt?.getTime() === appointment.startsAt.getTime())
        .map(({ id, appointment: { id: appointmentId, startsAt, patient } }) => ({
          id,
          appointmentId,
          patientName: patient.socialName ?? patient.name,
          byGuardian: isMinor(patient, saoPauloParts(startsAt).date),
          start: startsAt.toISOString(),
        })),
    }
  }

  async markSeen(accountId: string, ids: string[]) {
    await this.prisma.reminder.updateMany({
      where: { accountId, id: { in: ids.filter(isUuid) }, answer: 'declined', answerSeenAt: null },
      data: { answerSeenAt: new Date() },
    })
  }

  /** A link of a session cancelled, moved or started is refused as one that does not exist (AC-15). */
  private async findCurrent(token: string) {
    const reminder = await this.prisma.reminder.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { appointment: { select: { startsAt: true, status: true, durationMinutes: true } } },
    })
    const current =
      reminder && reminder.appointment.status === 'scheduled' && reminder.appointment.startsAt.getTime() === reminder.startsAt?.getTime() && reminder.startsAt > new Date()
    if (!current) throw invalidLink()
    return reminder
  }
}

function invalidLink() {
  return new NotFoundException({ message: REMINDER_MESSAGES.invalidLink })
}
