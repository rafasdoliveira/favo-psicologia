import { Injectable } from '@nestjs/common'
import { saoPauloInstant, saoPauloParts, USAGE_MONTHS } from '@favo/shared'
import type { PlatformUsage } from '@favo/shared'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

/**
 * SPEC-016: totals of the whole platform. The only admin route that reads appointments (ADR-023): it counts them by
 * month and reads nothing else of them.
 */
@Injectable()
export class UsageService {
  constructor(private readonly prisma: PrismaService) {}

  /** `db` is a transaction in the tests, so they see only what they store. */
  async numbers(now = new Date(), db: Prisma.TransactionClient = this.prisma): Promise<PlatformUsage> {
    const months = lastMonths(saoPauloParts(now).date.slice(0, 7))
    const from = saoPauloInstant(`${months[months.length - 1]}-01`, '00:00')
    const [accounts, activeAccounts, rows] = await Promise.all([
      db.account.count(),
      db.account.count({ where: { active: true } }),
      // Only what already started: a series scheduled for the whole year is not use (AC-3)
      db.$queryRaw<{ month: string; count: bigint }[]>`
        SELECT to_char(starts_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') AS month, count(*) AS count
        FROM appointments
        WHERE status <> 'cancelled' AND starts_at >= ${from} AND starts_at <= ${now}
        GROUP BY 1`,
    ])
    const counted = new Map(rows.map((row) => [row.month, Number(row.count)]))
    return { accounts, activeAccounts, appointments: months.map((month) => ({ month, count: counted.get(month) ?? 0 })) }
  }
}

/** `current` and the months before it, `YYYY-MM`, the current one first. */
function lastMonths(current: string) {
  const [year, month] = current.split('-').map(Number)
  const index = year * 12 + (month - 1)
  return Array.from({ length: USAGE_MONTHS }, (_, back) => {
    const value = index - back
    return `${Math.floor(value / 12)}-${String((value % 12) + 1).padStart(2, '0')}`
  })
}
