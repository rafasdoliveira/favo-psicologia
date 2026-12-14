import { Logger, ServiceUnavailableException } from '@nestjs/common'
import { HealthService } from './health.service'
import { PrismaService } from '../prisma/prisma.service'

function serviceWithDatabase(queryRaw: jest.Mock) {
  return new HealthService({ $queryRaw: queryRaw } as unknown as PrismaService)
}

describe('HealthService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('answers ok when the database responds', async () => {
    // Arrange
    const service = serviceWithDatabase(jest.fn().mockResolvedValue([{ '?column?': 1 }]))

    // Act
    const result = await service.check()

    // Assert
    expect(result).toEqual({ status: 'ok', database: 'up' })
  })

  it('answers service unavailable when the database does not respond', async () => {
    // Arrange
    const service = serviceWithDatabase(jest.fn().mockRejectedValue(new Error('connection refused')))

    // Act
    const result = service.check()

    // Assert
    await expect(result).rejects.toBeInstanceOf(ServiceUnavailableException)
  })

  it('logs the failure without the driver message', async () => {
    // Arrange
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
    const service = serviceWithDatabase(jest.fn().mockRejectedValue(new Error('password authentication failed for user "favo"')))

    // Act
    await service.check().catch(() => undefined)

    // Assert
    expect(logError).toHaveBeenCalledWith('Database unreachable (Error)')
  })
})
