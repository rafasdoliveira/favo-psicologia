import { ConfigService } from '@nestjs/config'
import { ReminderSender } from './reminder-sender.service'

type Dependencies = ConstructorParameters<typeof ReminderSender>

describe('ReminderSender', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  it.each([
    ['true', 1],
    ['false', 0],
  ])('AC-22 · with REMINDERS_ENABLED=%s, the start of the API looks for reminders %i times', async (value, times) => {
    // Arrange
    jest.useFakeTimers({ now: new Date('2026-12-30T12:00:00Z') })
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([]) }
    const none = {}
    const sender = new ReminderSender(
      prisma as unknown as Dependencies[0],
      none as Dependencies[1],
      none as Dependencies[2],
      none as Dependencies[3],
      new ConfigService({ REMINDERS_ENABLED: value }),
    )

    // Act
    sender.onApplicationBootstrap()
    await sender.onModuleDestroy()

    // Assert
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(times)
  })
})
