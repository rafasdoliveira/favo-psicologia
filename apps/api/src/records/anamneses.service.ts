import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { ANAMNESIS_MESSAGES, PATIENT_MESSAGES } from '@favo/shared'
import type { Anamnesis, AnamnesisAnswers, AnamnesisSaveData } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Anamnesis as StoredAnamnesis, Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const NOT_STARTED: Anamnesis = {
  status: 'not_started',
  revision: 0,
  answers: {},
  startedAt: null,
  updatedAt: null,
  finishedAt: null,
}

/** SPEC-009: the anamnesis of a patient, read and written only by the psychologist who started it. */
@Injectable()
export class AnamnesesService {
  constructor(private readonly prisma: PrismaService) {}

  async get(auth: AuthContext, patientId: string): Promise<Anamnesis> {
    const stored = await this.find(auth, patientId)
    return stored ? toAnamnesis(stored) : NOT_STARTED
  }

  async save(auth: AuthContext, patientId: string, { revision, answers, finish }: AnamnesisSaveData): Promise<Anamnesis> {
    const stored = await this.find(auth, patientId)
    if (stored?.finishedAt) throw new ConflictException({ message: ANAMNESIS_MESSAGES.alreadyFinished })
    if ((stored?.revision ?? 0) !== revision) throw outdated()
    const finishedAt = finish ? new Date() : null
    if (!stored) {
      const { accountId, userId: psychologistId } = auth
      const created = await this.prisma.anamnesis
        .create({ data: { accountId, patientId, psychologistId, answers, finishedAt } })
        .catch(startedMeanwhile)
      return toAnamnesis(created)
    }
    // The revision is checked again by the update itself: of two saves at once, only one finds it
    const [saved] = await this.prisma.anamnesis.updateManyAndReturn({
      where: { id: stored.id, accountId: auth.accountId, revision, finishedAt: null },
      data: { answers, finishedAt, revision: { increment: 1 } },
    })
    if (!saved) throw outdated()
    return toAnamnesis(saved)
  }

  /** Null when not started; another account's patient answers as one that does not exist (AC-18). */
  private async find({ accountId, userId }: AuthContext, patientId: string) {
    const patient = isUuid(patientId)
      ? await this.prisma.patient.findFirst({ where: { id: patientId, accountId }, select: { anamnesis: true } })
      : null
    if (!patient) throw new NotFoundException({ message: PATIENT_MESSAGES.notFound })
    if (patient.anamnesis && patient.anamnesis.psychologistId !== userId) {
      throw new ForbiddenException({ message: ANAMNESIS_MESSAGES.notYours })
    }
    return patient.anamnesis
  }
}

function outdated() {
  return new ConflictException({ message: ANAMNESIS_MESSAGES.outdated })
}

/** The patient has one anamnesis: of two first saves at once, the second finds it taken (AC-14). */
function startedMeanwhile(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw outdated()
  throw error
}

function toAnamnesis(stored: StoredAnamnesis): Anamnesis {
  return {
    status: stored.finishedAt ? 'finished' : 'incomplete',
    revision: stored.revision,
    answers: stored.answers as AnamnesisAnswers,
    startedAt: stored.startedAt.toISOString(),
    updatedAt: stored.updatedAt.toISOString(),
    finishedAt: stored.finishedAt?.toISOString() ?? null,
  }
}
