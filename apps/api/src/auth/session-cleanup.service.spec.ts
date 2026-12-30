import { Logger } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { SessionCleanupService } from './session-cleanup.service'

const DAY_MS = 24 * 60 * 60 * 1000

describe('SessionCleanupService', () => {
  let executeRaw: jest.Mock<Promise<number>>
  let service: SessionCleanupService

  beforeEach(() => {
    jest.useFakeTimers()
    executeRaw = jest.fn(() => Promise.resolve(0))
    service = new SessionCleanupService({ $executeRaw: executeRaw } as unknown as PrismaService)
  })

  afterEach(async () => {
    await service.onModuleDestroy()
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it('cleans when the API starts', () => {
    // Act
    service.onApplicationBootstrap()

    // Assert
    expect(executeRaw).toHaveBeenCalled()
  })

  it('cleans again each day, even after a failure', async () => {
    // Arrange
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    executeRaw.mockRejectedValue(new Error('connection lost'))
    service.onApplicationBootstrap()

    // Act
    await jest.advanceTimersByTimeAsync(2 * DAY_MS)

    // Assert: the first statement fails, so each cleanup makes one call
    expect(executeRaw).toHaveBeenCalledTimes(3)
    expect(error).toHaveBeenCalledWith('Failed to clean up the sessions (Error)')
  })

  it('stops when the API shuts down', async () => {
    // Arrange
    service.onApplicationBootstrap()
    await service.onModuleDestroy()
    executeRaw.mockClear()

    // Act
    await jest.advanceTimersByTimeAsync(2 * DAY_MS)

    // Assert
    expect(executeRaw).not.toHaveBeenCalled()
  })
})
