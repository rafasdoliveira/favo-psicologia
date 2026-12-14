import { ServiceUnavailableException } from '@nestjs/common'
import { HealthController } from './health.controller'
import { PrismaService } from '../prisma/prisma.service'

function controllerWithDatabase(queryRaw: jest.Mock) {
  return new HealthController({ $queryRaw: queryRaw } as unknown as PrismaService)
}

describe('HealthController', () => {
  it('answers ok when the database responds', async () => {
    // Arrange
    const controller = controllerWithDatabase(jest.fn().mockResolvedValue([{ '?column?': 1 }]))

    // Act
    const result = await controller.check()

    // Assert
    expect(result).toEqual({ status: 'ok', database: 'up' })
  })

  it('answers service unavailable when the database does not respond', async () => {
    // Arrange
    const controller = controllerWithDatabase(jest.fn().mockRejectedValue(new Error('connection refused')))

    // Act
    const result = controller.check()

    // Assert
    await expect(result).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})
