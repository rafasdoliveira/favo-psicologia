import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  ageOn,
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
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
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
      ...(query.search ? { searchKey: { contains: literal(searchKey(query.search)) } } : {}),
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
        data: { accountId, ...columns(data), guardians: { create: guardianRows(data) } },
        select: { id: true },
      })
      .catch(cpfRace)
    return { id: patient.id }
  }

  async get(accountId: string, id: string): Promise<PatientResponse> {
    return toPatient(await this.find(accountId, id), todayInSaoPaulo())
  }

  async update(accountId: string, id: string, data: PatientData): Promise<PatientResponse> {
    await this.find(accountId, id)
    await this.rejectTakenCpf(accountId, data.cpf, id)
    await this.prisma
      .$transaction([
        this.prisma.guardian.deleteMany({ where: { patientId: id } }),
        this.prisma.patient.update({
          where: { id },
          data: { ...columns(data), guardians: { create: guardianRows(data) } },
        }),
      ])
      .catch(cpfRace)
    return this.get(accountId, id)
  }

  /** Inactive patients leave the default list; nothing of theirs is deleted (AC-7, AC-9). */
  async setActive(accountId: string, id: string, active: boolean): Promise<PatientResponse> {
    if (!UUID.test(id)) throw notFound()
    const changed = await this.prisma.patient.updateMany({ where: { id, accountId }, data: { active } })
    if (changed.count === 0) throw notFound()
    return this.get(accountId, id)
  }

  /** Another account's patient answers as one that does not exist, so ids reveal nothing (AC-14). */
  private async find(accountId: string, id: string) {
    if (!UUID.test(id)) throw notFound()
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
    searchKey: searchKey(`${data.name} ${data.socialName ?? ''}`),
    birthDate: new Date(`${data.birthDate}T00:00:00Z`),
    phone: data.phone,
    email: data.email,
    cpf: data.cpf,
  }
}

function guardianRows(data: PatientData) {
  return data.guardians.map((guardian, position) => ({ position, ...guardian }))
}

/** `contains` sends a LIKE pattern: its wildcards in the search are taken as plain text. */
function literal(text: string) {
  return text.replace(/[\\%_]/g, '\\$&')
}

function toSummary(patient: Omit<StoredPatient, 'guardians'> & { guardians: StoredPatient['guardians'] }, today: string): PatientSummary {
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

function toPatient(patient: StoredPatient, today: string): PatientResponse {
  return {
    ...toSummary(patient, today),
    birthDate: isoDate(patient.birthDate),
    email: patient.email,
    cpf: patient.cpf,
    createdAt: patient.createdAt.toISOString(),
    guardians: patient.guardians.map(({ name, relationship, phone, email }) => ({ name, relationship, phone, email })),
  }
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10)
}

function notFound() {
  return new NotFoundException({ message: PATIENT_MESSAGES.notFound })
}

function cpfTaken() {
  return new ConflictException({ message: PATIENT_MESSAGES.cpfTaken, fields: { cpf: PATIENT_MESSAGES.cpfTaken } })
}

/** Another request stored the same CPF between the check and the write (AC-12). */
function cpfRace(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw cpfTaken()
  throw error
}
