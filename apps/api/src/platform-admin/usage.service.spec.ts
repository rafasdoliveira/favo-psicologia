import { PrismaService } from '../prisma/prisma.service'
import { UsageService } from './usage.service'

// SPEC-016 · See the usage numbers of the platform
describe('UsageService.numbers', () => {
  it('AC-5 · a platform without any account has every number at 0, and no month missing', async () => {
    // Arrange
    const empty = {
      account: { count: () => Promise.resolve(0) },
      $queryRaw: () => Promise.resolve([]),
    } as unknown as PrismaService
    const service = new UsageService(empty)

    // Act
    const usage = await service.numbers(new Date('2026-12-17T15:00:00Z'))

    // Assert
    expect(usage).toEqual({
      accounts: 0,
      activeAccounts: 0,
      appointments: ['2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06', '2026-05', '2026-04', '2026-03', '2026-02', '2026-01'].map(
        (month) => ({ month, count: 0 }),
      ),
    })
  })
})
