import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common'
import { AUTH_MESSAGES, crpKey, isCrp, searchKey, SESSION_MESSAGES, SIGN_UP_MESSAGES } from '@favo/shared'
import type { AccountUpdate, FeaturesUpdate, MyAccount } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { featuresOf } from '../auth/session.service'
import { crpTaken, isUniqueViolation } from '../auth/sign-up.service'
import { PrismaService } from '../prisma/prisma.service'

/** SPEC-018: the data of the signed-in psychologist and of her account. */
@Injectable()
export class MyAccountService {
  constructor(private readonly prisma: PrismaService) {}

  async get({ userId, accountId }: AuthContext): Promise<MyAccount> {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_accountId: { userId, accountId } },
      include: { user: true, account: true },
    })
    if (!membership) throw noAccess()
    const { user, account, role } = membership
    if (!user.termsAcceptedAt || !user.termsVersion) {
      // Only a platform admin, who has no account, may lack them
      throw new Error('User with an account against the constraint users_with_account_complete')
    }
    return {
      name: user.name,
      email: user.email,
      crp: user.crp,
      // It identifies who created the account, not the other members
      document: role === 'owner' ? account.document : null,
      features: featuresOf(account),
      termsAcceptedAt: user.termsAcceptedAt.toISOString(),
      termsVersion: user.termsVersion,
      accountName: account.name,
      role,
      createdAt: account.createdAt.toISOString(),
    }
  }

  async update(auth: AuthContext, { name, accountName }: AccountUpdate): Promise<MyAccount> {
    const current = await this.get(auth)
    const renamed = accountName !== current.accountName
    if (renamed && current.role !== 'owner') throw noAccess()
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: auth.userId }, data: { name } }),
      // The key goes along, or the platform admin would only find the account by its old name (SPEC-017, AC-5)
      ...(renamed
        ? [this.prisma.account.update({ where: { id: auth.accountId }, data: { name: accountName, searchKey: searchKey(accountName) } })]
        : []),
    ])
    return this.get(auth)
  }

  /** Turning one off hides what is of it and closes its routes; nothing is deleted (SPEC-032, AC-14). */
  async setFeatures(auth: AuthContext, { seesPatients, subletsRooms, crp }: FeaturesUpdate): Promise<MyAccount> {
    const current = await this.get(auth)
    if (current.role !== 'owner') throw noAccess()
    const missingCrp = seesPatients && current.crp === null
    if (missingCrp && !(crp && isCrp(crp))) {
      throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { crp: SIGN_UP_MESSAGES.crp } })
    }
    try {
      await this.prisma.$transaction([
        // Only where there is none: a CRP is corrected through the support (AC-17)
        ...(missingCrp && crp ? [this.prisma.user.updateMany({ where: { id: auth.userId, crp: null }, data: { crp, crpKey: crpKey(crp) } })] : []),
        this.prisma.account.update({ where: { id: auth.accountId }, data: { seesPatients, subletsRooms } }),
      ])
    } catch (error) {
      if (isUniqueViolation(error)) throw crpTaken()
      throw error
    }
    return this.get(auth)
  }
}

function noAccess() {
  return new ForbiddenException({ message: SESSION_MESSAGES.noAccess })
}
