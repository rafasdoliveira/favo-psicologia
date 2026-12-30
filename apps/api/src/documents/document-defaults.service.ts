import { Injectable } from '@nestjs/common'
import { ADULT_AGE, ageOn, currentClosing, DOCUMENT_MESSAGES, saoPauloParts, todayInSaoPaulo } from '@favo/shared'
import type { DocumentDefaults, DocumentPage } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { CareService } from '../care/care.service'
import { RecordAccessService } from '../care/record-access.service'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { usualTimes } from './usual-times'

/** Enough to see the habit of today, without the ones of a year ago. */
const LAST_SESSIONS = 12

/** What a new document is filled in with, from the record and the schedule (SPEC-026, AC-2, AC-3, AC-6). */
@Injectable()
export class DocumentDefaultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RecordAccessService,
    private readonly care: CareService,
  ) {}

  async get(auth: AuthContext, id: string): Promise<DocumentDefaults> {
    const { patientId } = await this.access.authorize(auth, id, DOCUMENT_MESSAGES.notYours)
    const done = { accountId: auth.accountId, patientId, status: 'scheduled', missed: null, startsAt: { lte: new Date() } } satisfies Prisma.AppointmentWhereInput
    const [care, patient, meetings, sessions, lastIssued] = await Promise.all([
      this.care.get(auth, patientId),
      this.prisma.patient.findUniqueOrThrow({
        where: { id: patientId, accountId: auth.accountId },
        select: { name: true, socialName: true, birthDate: true, guardians: { select: { name: true }, orderBy: { position: 'asc' }, take: 1 } },
      }),
      this.prisma.appointment.count({ where: done }),
      this.prisma.appointment.findMany({
        where: done,
        select: { startsAt: true, endsAt: true, durationMinutes: true },
        orderBy: { startsAt: 'desc' },
        take: LAST_SESSIONS,
      }),
      this.prisma.psychologicalDocument.findFirst({
        where: { issuedAt: { not: null }, type: { not: 'record' }, careRecord: { accountId: auth.accountId, psychologistId: auth.userId } },
        select: { page: true },
        orderBy: { issuedAt: 'desc' },
      }),
    ])
    const name = patient.socialName ?? patient.name
    const minor = ageOn(patient.birthDate.toISOString().slice(0, 10), todayInSaoPaulo()) < ADULT_AGE
    return {
      name,
      requestedBy: (minor && patient.guardians[0]?.name) || name,
      since: care.firstSession ? saoPauloParts(care.firstSession).date : '',
      until: currentClosing(care.closings)?.date ?? '',
      schedule: usualTimes(sessions),
      place: (lastIssued?.page as DocumentPage | null | undefined)?.place ?? '',
      meetings: meetings ? String(meetings) : '',
      duration: usualDuration(sessions),
      demand: care.goals.at(-1)?.demand ?? '',
    }
  }
}

/** The most common of the last sessions, the latest one first when they tie. */
function usualDuration(sessions: { durationMinutes: number }[]) {
  const counts = new Map<number, number>()
  for (const { durationMinutes } of sessions) counts.set(durationMinutes, (counts.get(durationMinutes) ?? 0) + 1)
  const [usual] = [...counts].sort(([, a], [, b]) => b - a)
  return usual ? `${usual[0]} minutos` : ''
}
