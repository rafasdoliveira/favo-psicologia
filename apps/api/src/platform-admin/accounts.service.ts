import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import { PLATFORM_ADMIN_MESSAGES } from '@favo/shared'
import type { AccountList, AccountListQuery, AccountSummary } from '@favo/shared'
import { isUuid } from '../common/uuid'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

/** Chosen field by field: nothing else of an account leaves the database (SPEC-014, AC-14). */
const SUMMARY = {
  id: true,
  name: true,
  createdAt: true,
  active: true,
  memberships: { where: { role: 'owner' }, orderBy: { createdAt: 'asc' }, take: 1, select: { user: { select: { email: true } } } },
} satisfies Prisma.AccountSelect

/** SPEC-014: the accounts of the platform, as the platform admin sees them. */
@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name)

  constructor(private readonly prisma: PrismaService) {}

  async list({ page, size }: AccountListQuery): Promise<AccountList> {
    const [accounts, total] = await this.prisma.$transaction([
      this.prisma.account.findMany({
        select: SUMMARY,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.account.count(),
    ])
    return { accounts: accounts.map(toSummary), total, page, size }
  }

  async setActive(adminId: string, id: string, active: boolean): Promise<AccountSummary> {
    if (!isUuid(id)) throw notFound()
    const { account, changed } = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.account.updateMany({ where: { id, active: !active }, data: { active } })
      if (!active) await tx.session.updateMany({ where: { accountId: id, endedAt: null }, data: { endedAt: new Date() } })
      return { account: await tx.account.findUnique({ where: { id }, select: SUMMARY }), changed: count > 0 }
    })
    if (!account) throw notFound()
    if (changed) this.logger.log(`Account ${id} ${active ? 'reactivated' : 'deactivated'} by the platform admin ${adminId}`)
    return toSummary(account)
  }
}

function toSummary({ id, name, createdAt, active, memberships }: Prisma.AccountGetPayload<{ select: typeof SUMMARY }>): AccountSummary {
  return { id, name, email: memberships[0]?.user.email ?? null, createdAt: createdAt.toISOString(), active }
}

function notFound() {
  return new NotFoundException({ message: PLATFORM_ADMIN_MESSAGES.accountNotFound })
}
