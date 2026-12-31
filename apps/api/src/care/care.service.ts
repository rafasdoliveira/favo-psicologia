import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import { CARE_MESSAGES, currentClosing, isCharged } from '@favo/shared'
import type {
  Care,
  CareClosing,
  CareFrequency,
  CareModality,
  ClosingData,
  ClosingReason,
  ContractData,
  ContractForm,
  ContractVersion,
  GoalsData,
  GoalsVersion,
  Referral,
  ReferralArea,
  ReferralData,
} from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { RecordAccessService } from './record-access.service'

const IN_ORDER = {
  contracts: { orderBy: { version: 'asc' } },
  goals: { orderBy: { version: 'asc' } },
  referrals: { orderBy: [{ date: 'asc' }, { savedAt: 'asc' }] },
  closings: { orderBy: { savedAt: 'asc' } },
} as const satisfies Prisma.CareRecordInclude

type StoredCare = Prisma.CareRecordGetPayload<{ include: typeof IN_ORDER }>

/** SPEC-025: the care of a patient, read and written only by the psychologist who follows them. */
@Injectable()
export class CareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RecordAccessService,
  ) {}

  async get(auth: AuthContext, id: string): Promise<Care> {
    const { patientId, active } = await this.access.authorize(auth, id, CARE_MESSAGES.notYours)
    const now = new Date()
    const done = { accountId: auth.accountId, patientId, status: 'scheduled', startsAt: { lte: now } } satisfies Prisma.AppointmentWhereInput
    const attended = { ...done, missed: null }
    const withoutNote = { ...attended, progressNote: null }
    const due = { ...done, fee: { gt: 0 }, paidOn: null }
    const newest = [{ startsAt: 'desc' }, { id: 'desc' }] satisfies Prisma.AppointmentOrderByWithRelationInput[]
    const [stored, first, missed, total, latest, owed] = await this.prisma.$transaction([
      this.prisma.careRecord.findUnique({ where: { patientId }, include: IN_ORDER }),
      this.prisma.appointment.findFirst({ where: attended, select: { startsAt: true }, orderBy: { startsAt: 'asc' } }),
      this.prisma.appointment.findMany({
        where: { ...done, missed: { not: null } },
        select: { id: true, startsAt: true, missed: true, fee: true },
        orderBy: { startsAt: 'asc' },
      }),
      this.prisma.appointment.count({ where: withoutNote }),
      this.prisma.appointment.findFirst({ where: withoutNote, select: { id: true, startsAt: true }, orderBy: newest }),
      this.prisma.appointment.aggregate({ where: due, _sum: { fee: true }, _count: true }),
    ])
    return {
      active,
      firstSession: first?.startsAt.toISOString() ?? null,
      contracts: stored?.contracts.map(toContract) ?? [],
      goals: stored?.goals.map(toGoals) ?? [],
      referrals: stored?.referrals.map(toReferral) ?? [],
      closings: stored?.closings.map(toClosing) ?? [],
      missed: missed.map((session) => ({
        appointmentId: session.id,
        start: session.startsAt.toISOString(),
        notified: session.missed === 'notified',
        charged: session.fee === null ? null : isCharged(session.fee.toFixed(2)),
      })),
      withoutNote: { total, latest: latest && { appointmentId: latest.id, start: latest.startsAt.toISOString() } },
      due: { amount: owed._sum.fee?.toFixed(2) ?? '0.00', appointments: owed._count },
    }
  }

  /** The next version; the ones before stay as they are (AC-6 to AC-8). */
  async saveContract(auth: AuthContext, patientId: string, data: ContractData): Promise<ContractVersion> {
    return this.write(auth, patientId, async (tx, care) => {
      const current = care.contracts.at(-1)
      checkVersion(data, current && toContract(current))
      const { version, date, ...terms } = data
      const saved = await tx.careContract.create({ data: { careRecordId: care.id, version: version + 1, date: day(date), ...terms } })
      return toContract(saved)
    })
  }

  async saveGoals(auth: AuthContext, patientId: string, data: GoalsData): Promise<GoalsVersion> {
    return this.write(auth, patientId, async (tx, care) => {
      const current = care.goals.at(-1)
      checkVersion(data, current && toGoals(current))
      const { version, demand, goals, reviewOn } = data
      const saved = await tx.careGoals.create({
        data: { careRecordId: care.id, version: version + 1, demand, goals, reviewOn: reviewOn ? day(reviewOn) : null },
      })
      return toGoals(saved)
    })
  }

  /** The same referral sent again is stored once (AC-16). */
  async refer(auth: AuthContext, patientId: string, data: ReferralData): Promise<{ referral: Referral; created: boolean }> {
    try {
      return await this.write(auth, patientId, async (tx, care) => {
        const saved = await tx.careReferral.create({ data: { ...data, date: day(data.date), careRecordId: care.id } })
        return { referral: toReferral(saved), created: true }
      })
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error
      const stored = await this.prisma.careReferral.findFirst({
        where: { id: data.id, careRecord: { patientId, accountId: auth.accountId, psychologistId: auth.userId } },
      })
      if (!stored || !sameValues(toReferral(stored), data)) throw new ConflictException({ message: CARE_MESSAGES.alreadySaved })
      return { referral: toReferral(stored), created: false }
    }
  }

  /** All or nothing: the closing, the patient inactive and, if she wants, the sessions still to come cancelled (AC-18). */
  async close(auth: AuthContext, id: string, { reason, date, summary, cancelUpcoming }: ClosingData): Promise<Care> {
    await this.write(auth, id, async (tx, care) => {
      const { accountId, patientId } = care
      await tx.careClosing.create({ data: { careRecordId: care.id, reason, date: day(date), summary } })
      await tx.patient.update({ where: { id: patientId, accountId }, data: { active: false } })
      if (!cancelUpcoming) return
      const now = new Date()
      await tx.appointment.updateMany({
        where: { accountId, patientId, status: 'scheduled', startsAt: { gt: now } },
        data: { status: 'cancelled', cancelledAt: now },
      })
    })
    return this.get(auth, id)
  }

  /** Also for a patient made inactive before there was a closing; an active one stays as it is (AC-20). */
  async resume(auth: AuthContext, id: string): Promise<Care> {
    await this.access.inTurn(auth, id, CARE_MESSAGES.notYours, async (tx, { careRecordId, patientId }) => {
      if (careRecordId) await tx.careClosing.updateMany({ where: { careRecordId, resumedAt: null }, data: { resumedAt: new Date() } })
      await tx.patient.update({ where: { id: patientId, accountId: auth.accountId }, data: { active: true } })
    })
    return this.get(auth, id)
  }

  /** A change of a care that goes on; a closed one has to be resumed first (AC-19). */
  private write<T>(auth: AuthContext, patientId: string, work: (tx: Prisma.TransactionClient, care: StoredCare) => Promise<T>) {
    return this.access.change(auth, patientId, CARE_MESSAGES.notYours, async (tx, { careRecordId, active }) => {
      const care = await tx.careRecord.findUniqueOrThrow({ where: { id: careRecordId }, include: IN_ORDER })
      if (!active || currentClosing(care.closings.map(toClosing))) throw new ConflictException({ message: CARE_MESSAGES.closed })
      return work(tx, care)
    })
  }
}

function checkVersion<T extends { version: number }>(sent: T, current: T | undefined) {
  if (sent.version !== (current?.version ?? 0)) throw new ConflictException({ message: CARE_MESSAGES.outdated })
  if (current && sameValues(current, sent)) throw new BadRequestException({ message: CARE_MESSAGES.unchanged })
}

function sameValues<T extends object>(stored: T, sent: T) {
  return Object.entries(sent).every(([key, value]) => stored[key as keyof T] === value)
}

/** A YYYY-MM-DD date as a `@db.Date` column takes it. */
function day(date: string) {
  return new Date(`${date}T00:00:00Z`)
}

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10)
}

function toContract(stored: StoredCare['contracts'][number]): ContractVersion {
  const { version, missedCharged, notice, other } = stored
  return {
    version,
    form: stored.form as ContractForm,
    date: isoDay(stored.date),
    fee: stored.fee.toFixed(2),
    frequency: stored.frequency as CareFrequency,
    modality: stored.modality as CareModality,
    missedCharged,
    notice,
    other,
    savedAt: stored.savedAt.toISOString(),
  }
}

function toGoals({ version, demand, goals, reviewOn, savedAt }: StoredCare['goals'][number]): GoalsVersion {
  return { version, demand, goals, reviewOn: reviewOn && isoDay(reviewOn), savedAt: savedAt.toISOString() }
}

function toReferral({ id, area, date, professional, reason, continues, savedAt }: StoredCare['referrals'][number]): Referral {
  return { id, area: area as ReferralArea, date: isoDay(date), professional, reason, continues, savedAt: savedAt.toISOString() }
}

function toClosing({ reason, date, summary, savedAt, resumedAt }: StoredCare['closings'][number]): CareClosing {
  return { reason: reason as ClosingReason, date: isoDay(date), summary, savedAt: savedAt.toISOString(), resumedAt: resumedAt?.toISOString() ?? null }
}
