import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { ANAMNESIS_MESSAGES, PATIENT_MESSAGES, sameAnswers } from '@favo/shared'
import type {
  Anamnesis,
  AnamnesisAnswers,
  AnamnesisCorrectionData,
  AnamnesisSaveData,
  AnamnesisVersion,
  AnamnesisVersionList,
} from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const WITH_PSYCHOLOGIST = { psychologist: { select: { name: true, crp: true } } } as const

type StoredAnamnesis = Prisma.AnamnesisGetPayload<{ include: typeof WITH_PSYCHOLOGIST }>
type FinishedAnamnesis = StoredAnamnesis & { finishedAt: Date }

const NOT_STARTED: Anamnesis = {
  status: 'not_started',
  model: null,
  revision: 0,
  answers: {},
  startedAt: null,
  updatedAt: null,
  finishedAt: null,
  version: null,
  correctedAt: null,
  psychologist: null,
}

/** SPEC-009, SPEC-010 and SPEC-019: the anamnesis of a patient, read and written only by the psychologist who started it. */
@Injectable()
export class AnamnesesService {
  constructor(private readonly prisma: PrismaService) {}

  async get(auth: AuthContext, patientId: string): Promise<Anamnesis> {
    const stored = await this.find(auth, patientId)
    return stored ? toAnamnesis(stored) : NOT_STARTED
  }

  async save(auth: AuthContext, patientId: string, { model, revision, answers, finish }: AnamnesisSaveData): Promise<Anamnesis> {
    const stored = await this.find(auth, patientId)
    if (stored?.finishedAt) throw new ConflictException({ message: ANAMNESIS_MESSAGES.alreadyFinished })
    if ((stored?.revision ?? 0) !== revision) throw outdated()
    if (stored && stored.model !== model) throw modelFixed()
    const finishedAt = finish ? new Date() : null
    if (!stored) {
      const { accountId, userId: psychologistId } = auth
      const created = await this.prisma.anamnesis
        .create({ data: { accountId, patientId, psychologistId, model, answers, finishedAt }, include: WITH_PSYCHOLOGIST })
        .catch(startedMeanwhile)
      return toAnamnesis(created)
    }
    // The revision is checked again by the update itself: of two saves at once, only one finds it
    const [saved] = await this.prisma.anamnesis.updateManyAndReturn({
      where: { id: stored.id, accountId: auth.accountId, revision, finishedAt: null },
      data: { answers, finishedAt, revision: { increment: 1 } },
    })
    if (!saved) throw outdated()
    return toAnamnesis({ ...saved, psychologist: stored.psychologist })
  }

  /** The answers replaced stay as they were, in a version of their own (SPEC-010, AC-1, AC-2). */
  async correct(auth: AuthContext, patientId: string, { model, revision, answers }: AnamnesisCorrectionData): Promise<Anamnesis> {
    const stored = await this.find(auth, patientId)
    if (!isFinished(stored)) throw new ConflictException({ message: ANAMNESIS_MESSAGES.notFinished })
    if (stored.revision !== revision) throw outdated()
    if (stored.model !== model) throw modelFixed()
    if (sameAnswers(stored.answers as AnamnesisAnswers, answers)) {
      throw new BadRequestException({ message: ANAMNESIS_MESSAGES.unchanged })
    }
    const now = new Date()
    const saved = await this.prisma.$transaction(async (tx) => {
      // As in save: the update finds the revision only once, and what was read above is what it replaces
      const [updated] = await tx.anamnesis.updateManyAndReturn({
        where: { id: stored.id, accountId: auth.accountId, revision },
        data: { answers, correctedAt: now, revision: { increment: 1 }, version: { increment: 1 } },
      })
      if (!updated) throw outdated()
      await tx.anamnesisVersion.create({
        data: {
          anamnesisId: stored.id,
          number: stored.version,
          answers: stored.answers as AnamnesisAnswers,
          savedAt: savedAt(stored),
          replacedAt: now,
        },
      })
      return updated
    })
    return toAnamnesis({ ...saved, psychologist: stored.psychologist })
  }

  async versions(auth: AuthContext, patientId: string): Promise<AnamnesisVersionList> {
    const stored = await this.find(auth, patientId)
    if (!isFinished(stored)) return { versions: [] }
    const replaced = await this.prisma.anamnesisVersion.findMany({
      // Not the ones of a correction made since the line above, which would repeat the current one
      where: { anamnesisId: stored.id, number: { lt: stored.version } },
      select: { number: true, savedAt: true },
      orderBy: { number: 'desc' },
    })
    const all = [{ number: stored.version, savedAt: savedAt(stored) }, ...replaced]
    return { versions: all.map((version) => ({ number: version.number, savedAt: version.savedAt.toISOString() })) }
  }

  async version(auth: AuthContext, patientId: string, number: string): Promise<AnamnesisVersion> {
    const stored = await this.find(auth, patientId)
    const wanted = /^[1-9]\d{0,8}$/.test(number) ? Number(number) : 0
    if (!isFinished(stored) || wanted < 1 || wanted > stored.version) throw versionNotFound()
    if (wanted === stored.version) return toVersion({ ...stored, number: wanted, savedAt: savedAt(stored), replacedAt: null }, stored)
    const replaced = await this.prisma.anamnesisVersion.findUnique({
      where: { anamnesisId_number: { anamnesisId: stored.id, number: wanted } },
    })
    if (!replaced) throw versionNotFound()
    return toVersion(replaced, stored)
  }

  /** Null when not started; another account's patient answers as one that does not exist (SPEC-009, AC-18). */
  private async find({ accountId, userId }: AuthContext, patientId: string) {
    const patient = isUuid(patientId)
      ? await this.prisma.patient.findFirst({
          where: { id: patientId, accountId },
          select: { anamnesis: { include: WITH_PSYCHOLOGIST }, careRecord: { select: { psychologistId: true } } },
        })
      : null
    if (!patient) throw new NotFoundException({ message: PATIENT_MESSAGES.notFound })
    // The care may have been started before the anamnesis, by who follows the patient (SPEC-025)
    if ([patient.anamnesis, patient.careRecord].some((part) => part && part.psychologistId !== userId)) {
      throw new ForbiddenException({ message: ANAMNESIS_MESSAGES.notYours })
    }
    return patient.anamnesis
  }
}

function isFinished(stored: StoredAnamnesis | null): stored is FinishedAnamnesis {
  return Boolean(stored?.finishedAt)
}

/** When the current version was saved: the last correction or, without one, the finishing. */
function savedAt(stored: FinishedAnamnesis) {
  return stored.correctedAt ?? stored.finishedAt
}

function outdated() {
  return new ConflictException({ message: ANAMNESIS_MESSAGES.outdated })
}

/** The answers belong to the questions of the model: another one would leave them without theirs (SPEC-019, AC-7). */
function modelFixed() {
  return new ConflictException({ message: ANAMNESIS_MESSAGES.modelFixed })
}

function versionNotFound() {
  return new NotFoundException({ message: ANAMNESIS_MESSAGES.versionNotFound })
}

/** The patient has one anamnesis: of two first saves at once, the second finds it taken (SPEC-009, AC-14). */
function startedMeanwhile(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw outdated()
  throw error
}

function toAnamnesis(stored: StoredAnamnesis): Anamnesis {
  return {
    status: stored.finishedAt ? 'finished' : 'incomplete',
    model: stored.model,
    revision: stored.revision,
    answers: stored.answers as AnamnesisAnswers,
    startedAt: stored.startedAt.toISOString(),
    updatedAt: stored.updatedAt.toISOString(),
    finishedAt: stored.finishedAt?.toISOString() ?? null,
    version: stored.finishedAt ? stored.version : null,
    correctedAt: stored.correctedAt?.toISOString() ?? null,
    psychologist: withCrp(stored.psychologist),
  }
}

interface VersionRow {
  number: number
  answers: Prisma.JsonValue
  savedAt: Date
  replacedAt: Date | null
}

function toVersion({ number, answers, savedAt: saved, replacedAt }: VersionRow, { model, psychologist }: StoredAnamnesis): AnamnesisVersion {
  return {
    number,
    model,
    savedAt: saved.toISOString(),
    replacedAt: replacedAt?.toISOString() ?? null,
    answers: answers as AnamnesisAnswers,
    psychologist: withCrp(psychologist),
  }
}

/** Who fills in an anamnesis always has a CRP: only a platform admin may lack one, and has no patients (SPEC-014). */
function withCrp({ name, crp }: StoredAnamnesis['psychologist']) {
  return { name, crp: crp ?? '' }
}
