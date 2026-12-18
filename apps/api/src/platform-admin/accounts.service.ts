import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import { addDays, PLATFORM_ADMIN_MESSAGES, saoPauloInstant, saoPauloParts, searchKey } from '@favo/shared'
import type { AccountList, AccountListQuery, AccountSummary } from '@favo/shared'
import { literal } from '../common/like'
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

type StoredAccount = Prisma.AccountGetPayload<{ select: typeof SUMMARY }>

/** SPEC-014 and SPEC-017: the accounts of the platform, as the platform admin sees them. */
@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name)

  constructor(private readonly prisma: PrismaService) {}

  async list(query: AccountListQuery): Promise<AccountList> {
    const { page, size } = query
    const where = filters(query)
    const [accounts, total] = await this.prisma.$transaction([
      this.prisma.account.findMany({
        where,
        select: SUMMARY,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.account.count({ where }),
    ])
    return { accounts: await this.withUse(accounts, new Date()), total, page, size }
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
    const [summary] = await this.withUse([account], new Date())
    return summary
  }

  /**
   * Of the patients and the appointments, only how many (ADR-027): the queries read the account, the start and the
   * status, and nothing else of them.
   */
  private async withUse(accounts: StoredAccount[], now: Date): Promise<AccountSummary[]> {
    if (accounts.length === 0) return []
    const accountId = { in: accounts.map(({ id }) => id) }
    const monthStart = saoPauloInstant(`${saoPauloParts(now).date.slice(0, 7)}-01`, '00:00')
    const [patients, sessions, appointments] = await Promise.all([
      this.prisma.patient.groupBy({ by: ['accountId'], where: { accountId }, _count: { _all: true } }),
      this.prisma.session.groupBy({ by: ['accountId'], where: { accountId }, _max: { lastUsedAt: true } }),
      // Only what already started, as in SPEC-016 (AC-3): a series scheduled for the whole month is not use
      this.prisma.appointment.groupBy({
        by: ['accountId'],
        where: { accountId, status: { not: 'cancelled' }, startsAt: { gte: monthStart, lte: now } },
        _count: { _all: true },
      }),
    ])
    const patientsOf = new Map(patients.map((row) => [row.accountId, row._count._all]))
    const lastAccessOf = new Map(sessions.map((row) => [row.accountId, row._max.lastUsedAt]))
    const appointmentsOf = new Map(appointments.map((row) => [row.accountId, row._count._all]))
    return accounts.map((account) => ({
      ...toSummary(account),
      patients: patientsOf.get(account.id) ?? 0,
      lastAccessAt: lastAccessOf.get(account.id)?.toISOString() ?? null,
      appointmentsThisMonth: appointmentsOf.get(account.id) ?? 0,
    }))
  }
}

/** Every filter given, together (SPEC-017, AC-8). */
function filters({ search, status, from, to }: AccountListQuery): Prisma.AccountWhereInput {
  const where: Prisma.AccountWhereInput = {}
  if (status) where.active = status === 'active'
  // The days of the period are the ones of Brasília (AC-7)
  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: saoPauloInstant(from, '00:00') } : {}),
      ...(to ? { lt: saoPauloInstant(addDays(to, 1), '00:00') } : {}),
    }
  }
  if (search) {
    where.OR = [
      { searchKey: { contains: literal(searchKey(search)) } },
      { memberships: { some: { role: 'owner', user: { email: { contains: literal(search), mode: 'insensitive' } } } } },
    ]
  }
  return where
}

function toSummary({ id, name, createdAt, active, memberships }: StoredAccount) {
  return { id, name, email: memberships[0]?.user.email ?? null, createdAt: createdAt.toISOString(), active }
}

function notFound() {
  return new NotFoundException({ message: PLATFORM_ADMIN_MESSAGES.accountNotFound })
}
