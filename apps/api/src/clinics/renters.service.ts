import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { CLINIC_MESSAGES, crpKey, inOrderOfName } from '@favo/shared'
import type { Renter, RenterData, RenterList } from '@favo/shared'
import { isUniqueViolation } from '../auth/sign-up.service'
import { isUuid } from '../common/uuid'
import type { Renter as StoredRenter } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

/**
 * SPEC-033: who rents the rooms of an account, as its own record. Never compared with who has an account in Favo, or the answer
 * would tell who uses it (AC-19).
 */
@Injectable()
export class RentersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(accountId: string): Promise<RenterList> {
    const renters = await this.prisma.renter.findMany({ where: { accountId } })
    return { renters: inOrderOfName(renters.map(toRenter)) }
  }

  async create(accountId: string, data: RenterData): Promise<Renter> {
    return toRenter(await this.prisma.renter.create({ data: { accountId, ...columns(data) } }).catch(crpTaken))
  }

  async update(accountId: string, id: string, data: RenterData): Promise<Renter> {
    const renter = isUuid(id) ? await this.prisma.renter.findFirst({ where: { id, accountId }, select: { id: true } }) : null
    if (!renter) throw new NotFoundException({ message: CLINIC_MESSAGES.renterNotFound })
    return toRenter(await this.prisma.renter.update({ where: { id, accountId }, data: columns(data) }).catch(crpTaken))
  }
}

function columns(data: RenterData) {
  return { ...data, crpKey: data.crp && crpKey(data.crp) }
}

function toRenter({ id, name, crp, phone, email }: StoredRenter): Renter {
  return { id, name, crp, phone, email }
}

function crpTaken(error: unknown): never {
  if (!isUniqueViolation(error)) throw error
  throw new ConflictException({ message: CLINIC_MESSAGES.crpTaken, fields: { crp: CLINIC_MESSAGES.crpTaken } })
}
