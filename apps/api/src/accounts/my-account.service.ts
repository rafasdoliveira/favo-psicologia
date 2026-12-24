import { ForbiddenException, Injectable } from '@nestjs/common'
import { searchKey, SESSION_MESSAGES } from '@favo/shared'
import type { AccountUpdate, MyAccount } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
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
    if (!user.crp || !user.termsAcceptedAt || !user.termsVersion) {
      // Only a platform admin, who has no account, may lack them
      throw new Error('User with an account against the constraint users_psychologist_complete')
    }
    return {
      name: user.name,
      email: user.email,
      crp: user.crp,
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
}

function noAccess() {
  return new ForbiddenException({ message: SESSION_MESSAGES.noAccess })
}
