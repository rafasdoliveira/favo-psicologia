import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { PATIENT_MESSAGES } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const RECORD = {
  id: true,
  active: true,
  anamnesis: { select: { psychologistId: true } },
  careRecord: { select: { id: true, psychologistId: true } },
} as const

interface PatientRecord {
  patientId: string
  active: boolean
  /** Null while nothing of the care or of the documents was written. */
  careRecordId: string | null
  anamnesisStarted: boolean
}

/**
 * Whose the record of a patient is (SPEC-025, AC-23): of who started the anamnesis or first wrote about the care. `refusal` is
 * what a colleague of the account reads; another account's patient answers as one that does not exist.
 */
@Injectable()
export class RecordAccessService {
  constructor(private readonly prisma: PrismaService) {}

  authorize(auth: AuthContext, patientId: string, refusal: string): Promise<PatientRecord> {
    return this.find(this.prisma, auth, patientId, refusal)
  }

  /** A change that writes in the record; the first one makes the record hers. */
  change<T>(
    auth: AuthContext,
    patientId: string,
    refusal: string,
    work: (tx: Prisma.TransactionClient, record: PatientRecord & { careRecordId: string }) => Promise<T>,
  ): Promise<T> {
    return this.inTurn(auth, patientId, refusal, async (tx, record) => {
      const careRecordId = record.careRecordId ?? (await this.start(tx, auth, record.patientId))
      return work(tx, { ...record, careRecordId })
    })
  }

  /** Runs one change of the patient's care at a time, all or nothing, without making the record of anyone. */
  async inTurn<T>(
    auth: AuthContext,
    patientId: string,
    refusal: string,
    work: (tx: Prisma.TransactionClient, record: PatientRecord) => Promise<T>,
  ): Promise<T> {
    // Refused before waiting for the lock
    await this.authorize(auth, patientId, refusal)
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM patients WHERE id = ${patientId}::uuid AND account_id = ${auth.accountId}::uuid FOR UPDATE`
      return work(tx, await this.find(tx, auth, patientId, refusal))
    })
  }

  private async start(tx: Prisma.TransactionClient, { accountId, userId: psychologistId }: AuthContext, patientId: string) {
    const { id } = await tx.careRecord.create({ data: { accountId, patientId, psychologistId }, select: { id: true } })
    return id
  }

  private async find(db: Prisma.TransactionClient, { accountId, userId }: AuthContext, id: string, refusal: string): Promise<PatientRecord> {
    const patient = isUuid(id) ? await db.patient.findFirst({ where: { id, accountId }, select: RECORD }) : null
    if (!patient) throw new NotFoundException({ message: PATIENT_MESSAGES.notFound })
    const { anamnesis, careRecord } = patient
    if ([anamnesis, careRecord].some((part) => part && part.psychologistId !== userId)) throw new ForbiddenException({ message: refusal })
    return { patientId: patient.id, active: patient.active, careRecordId: careRecord?.id ?? null, anamnesisStarted: anamnesis !== null }
  }
}
