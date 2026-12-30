import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  ageOn,
  AUTH_MESSAGES,
  hasReminderRecipient,
  Patient as PatientResponse,
  PatientCreated,
  PatientData,
  PatientList,
  PatientListQuery,
  PATIENT_MESSAGES,
  PatientSummary,
  searchKey,
  todayInSaoPaulo,
} from '@favo/shared'
import { literal } from '../common/like'
import { isUuid } from '../common/uuid'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const GUARDIANS_IN_ORDER = { guardians: { orderBy: { position: 'asc' } } } as const

type StoredPatient = Prisma.PatientGetPayload<{ include: typeof GUARDIANS_IN_ORDER }>

/** SPEC-004: the patients of an account and their guardians. Every query is filtered by the account. */
@Injectable()
export class PatientsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(accountId: string, query: PatientListQuery): Promise<PatientList> {
    const where: Prisma.PatientWhereInput = {
      accountId,
      ...(query.status === 'active' ? { active: true } : {}),
      ...(query.search ? hasEveryWord(query.search) : {}),
    }
    const [patients, total] = await this.prisma.$transaction([
      this.prisma.patient.findMany({
        where,
        include: { guardians: { orderBy: { position: 'asc' }, take: 1 } },
        orderBy: [{ sortKey: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.patient.count({ where }),
    ])
    const today = todayInSaoPaulo()
    return { patients: patients.map((patient) => toSummary(patient, today)), total, page: query.page, size: query.size }
  }

  async create(accountId: string, data: PatientData): Promise<PatientCreated> {
    await this.rejectTakenCpf(accountId, data.cpf)
    const patient = await this.prisma.patient
      .create({
        data: { accountId, ...columns(data), remindersAcceptedAt: data.acceptsReminders ? new Date() : null, guardians: { create: guardianRows(data) } },
        select: { id: true },
      })
      .catch(cpfRace)
    return { id: patient.id }
  }

  async get(accountId: string, id: string): Promise<PatientResponse> {
    const patient = await this.find(accountId, id)
    const now = new Date()
    const sessions = { accountId, patientId: id, status: 'scheduled' }
    const [first, next] = await Promise.all([
      this.prisma.appointment.findFirst({
        where: { ...sessions, startsAt: { lte: now } },
        select: { startsAt: true },
        orderBy: { startsAt: 'asc' },
      }),
      this.prisma.appointment.findFirst({
        where: { ...sessions, startsAt: { gt: now } },
        select: { id: true, startsAt: true },
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      }),
    ])
    return toPatient(patient, todayInSaoPaulo(now), {
      firstAppointmentAt: first?.startsAt.toISOString() ?? null,
      nextAppointment: next && { id: next.id, start: next.startsAt.toISOString() },
    })
  }

  async update(accountId: string, id: string, data: PatientData): Promise<PatientResponse> {
    await this.find(accountId, id)
    await this.rejectTakenCpf(accountId, data.cpf, id)
    await this.prisma
      .$transaction(async (tx) => {
        // Two edits at once would each delete the guardians and insert theirs: the row lock makes the second wait for the first
        const [stored] = await tx.$queryRaw<{ accepted: Date | null }[]>`
          SELECT reminders_accepted_at AS accepted FROM patients WHERE id = ${id}::uuid AND account_id = ${accountId}::uuid FOR UPDATE`
        if (data.acceptsReminders === undefined && stored.accepted && !hasReminderRecipient(data)) throw noRecipient()
        // Accepting again keeps the first date; left out, the choice stays as it is (SPEC-031, AC-4)
        const reminders = data.acceptsReminders === undefined ? {} : { remindersAcceptedAt: data.acceptsReminders ? (stored.accepted ?? new Date()) : null }
        await tx.guardian.deleteMany({ where: { patientId: id, patient: { accountId } } })
        await tx.patient.update({
          where: { id, accountId },
          data: { ...columns(data), ...reminders, guardians: { create: guardianRows(data) } },
        })
      })
      .catch(cpfRace)
    return this.get(accountId, id)
  }

  /** Inactive patients leave the default list; nothing of theirs is deleted (AC-7, AC-9). */
  async setActive(accountId: string, id: string, active: boolean): Promise<PatientResponse> {
    if (!isUuid(id)) throw notFound()
    const changed = await this.prisma.patient.updateMany({ where: { id, accountId }, data: { active } })
    if (changed.count === 0) throw notFound()
    return this.get(accountId, id)
  }

  /** Another account's patient answers as one that does not exist, so ids reveal nothing (AC-14). */
  private async find(accountId: string, id: string) {
    if (!isUuid(id)) throw notFound()
    const patient = await this.prisma.patient.findFirst({ where: { id, accountId }, include: GUARDIANS_IN_ORDER })
    if (!patient) throw notFound()
    return patient
  }

  private async rejectTakenCpf(accountId: string, cpf: string | null, exceptId?: string) {
    if (!cpf) return
    const taken = await this.prisma.patient.count({ where: { accountId, cpf, ...(exceptId ? { NOT: { id: exceptId } } : {}) } })
    if (taken) throw cpfTaken()
  }
}

function columns(data: PatientData) {
  const displayName = data.socialName ?? data.name
  return {
    name: data.name,
    socialName: data.socialName,
    sortKey: searchKey(displayName),
    nameKey: searchKey(data.name),
    birthDate: new Date(`${data.birthDate}T00:00:00Z`),
    phone: data.phone,
    email: data.email,
    cpf: data.cpf,
  }
}

/** All the words in the full name, or all in the name shown (the social one, if any): never some in each (SPEC-004, AC-5). */
function hasEveryWord(search: string): Prisma.PatientWhereInput {
  const words = searchKey(search).split(' ').map((word) => ({ contains: literal(word) }))
  return { OR: [{ AND: words.map((nameKey) => ({ nameKey })) }, { AND: words.map((sortKey) => ({ sortKey })) }] }
}

function guardianRows(data: PatientData) {
  return data.guardians.map((guardian, position) => ({ position, ...guardian }))
}

function toSummary(patient: StoredPatient, today: string): PatientSummary {
  const first = patient.guardians[0]
  return {
    id: patient.id,
    name: patient.name,
    socialName: patient.socialName,
    displayName: patient.socialName ?? patient.name,
    age: ageOn(isoDate(patient.birthDate), today),
    phone: patient.phone,
    active: patient.active,
    firstGuardian: first ? { name: first.name, phone: first.phone } : null,
  }
}

function toPatient(
  patient: StoredPatient,
  today: string,
  sessions: Pick<PatientResponse, 'firstAppointmentAt' | 'nextAppointment'>,
): PatientResponse {
  return {
    ...toSummary(patient, today),
    birthDate: isoDate(patient.birthDate),
    email: patient.email,
    cpf: patient.cpf,
    createdAt: patient.createdAt.toISOString(),
    remindersAcceptedAt: patient.remindersAcceptedAt?.toISOString() ?? null,
    guardians: patient.guardians.map(({ name, relationship, phone, email }) => ({ name, relationship, phone, email })),
    ...sessions,
  }
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10)
}

function notFound() {
  return new NotFoundException({ message: PATIENT_MESSAGES.notFound })
}

/** The same answer as the form's, when what accepted before would be left without an e-mail (SPEC-031, AC-3). */
function noRecipient() {
  return new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { acceptsReminders: PATIENT_MESSAGES.remindersEmail } })
}

function cpfTaken() {
  return new ConflictException({ message: PATIENT_MESSAGES.cpfTaken, fields: { cpf: PATIENT_MESSAGES.cpfTaken } })
}

const CPF_INDEX = 'patients_account_id_cpf_key'

/** Another request stored the same CPF between the check and the write (AC-12). */
function cpfRace(error: unknown): never {
  if (isCpfTaken(error)) throw cpfTaken()
  throw error
}

export function isCpfTaken(error: unknown) {
  return isUniqueViolationOf(error, CPF_INDEX)
}

// With the pg driver adapter the violated index comes in meta.driverAdapterError, not in meta.target
function isUniqueViolationOf(error: unknown, index: string) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') return false
  const meta = error.meta as { driverAdapterError?: { cause?: { constraint?: { index?: string } } } } | undefined
  return meta?.driverAdapterError?.cause?.constraint?.index === index
}
