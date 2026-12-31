import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { CLINIC_MESSAGES, crpKey, inOrderOfName } from '@favo/shared'
import type { Renter, RenterData, RenterList, RenterSaved } from '@favo/shared'
import { isUniqueViolation } from '../auth/sign-up.service'
import { isUuid } from '../common/uuid'
import type { Renter as StoredRenter } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { RentalInvitesService } from './rental-invites.service'

/**
 * SPEC-033: who rents the rooms of an account, as its own record. Never compared with who has an account in Favo, or the answer
 * would tell who uses it (AC-19).
 */
@Injectable()
export class RentersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invites: RentalInvitesService,
  ) {}

  async list(accountId: string): Promise<RenterList> {
    const renters = await this.prisma.renter.findMany({ where: { accountId } })
    return { renters: inOrderOfName(renters.map(toRenter)) }
  }

  async create(accountId: string, data: RenterData): Promise<RenterSaved> {
    const invite = this.inviteTo(accountId, data, null)
    const renter = await this.prisma.renter.create({ data: { accountId, ...columns(data), ...invite?.stored } }).catch(crpTaken)
    return this.sent(renter, invite?.token)
  }

  /** Without `invite`, who can see the rentals stays as it is; false takes it away, and deletes nothing (SPEC-035, AC-31). */
  async update(accountId: string, id: string, data: RenterData): Promise<RenterSaved> {
    if (!isUuid(id)) throw renterNotFound()
    const { renter, token } = await this.prisma.$transaction(async (tx) => {
      // An invitation accepted meanwhile is either seen here or waits, and never gets another link
      await tx.$queryRaw`SELECT id FROM renters WHERE id = ${id}::uuid AND account_id = ${accountId}::uuid FOR NO KEY UPDATE`
      const before = await tx.renter.findFirst({ where: { id, accountId } })
      if (!before) throw renterNotFound()
      const invite = this.inviteTo(accountId, data, before)
      const access = data.invite === false ? { linkedAccountId: null, linkedAt: null, inviteTokenHash: null, inviteExpiresAt: null } : invite?.stored
      return { renter: await tx.renter.update({ where: { id, accountId }, data: { ...columns(data), ...access } }).catch(crpTaken), token: invite?.token }
    })
    return this.sent(renter, token)
  }

  /** A new link only for who has none, for another address, or when asked again (SPEC-035, AC-27). */
  private inviteTo(accountId: string, { invite, resend, email }: RenterData, before: StoredRenter | null) {
    if (!invite || before?.linkedAccountId) return null
    if (before?.inviteTokenHash && before.email === email && !resend) return null
    this.invites.countOne(accountId)
    return this.invites.newInvite()
  }

  private async sent(renter: StoredRenter, token: string | undefined): Promise<RenterSaved> {
    if (!token || !renter.email) return toRenter(renter)
    if (await this.invites.send(renter.accountId, renter.id, renter.email, token)) return toRenter(renter)
    return { ...toRenter({ ...renter, inviteTokenHash: null, inviteExpiresAt: null }), inviteFailed: true }
  }
}

function columns({ name, crp, phone, email }: RenterData) {
  return { name, crp, crpKey: crp && crpKey(crp), phone, email }
}

function toRenter({ id, name, crp, phone, email, linkedAccountId, linkedAt, inviteTokenHash, inviteExpiresAt }: StoredRenter): Renter {
  const access = linkedAccountId ? 'linked' : inviteTokenHash ? 'invited' : 'record'
  return { id, name, crp, phone, email, access, linkedAt: linkedAccountId ? (linkedAt?.toISOString() ?? null) : null, inviteUntil: access === 'invited' ? (inviteExpiresAt?.toISOString() ?? null) : null }
}

const renterNotFound = () => new NotFoundException({ message: CLINIC_MESSAGES.renterNotFound })

function crpTaken(error: unknown): never {
  if (!isUniqueViolation(error)) throw error
  throw new ConflictException({ message: CLINIC_MESSAGES.crpTaken, fields: { crp: CLINIC_MESSAGES.crpTaken } })
}
