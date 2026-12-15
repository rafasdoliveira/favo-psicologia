import { ConfigService } from '@nestjs/config'
import { createJwtOptions } from './auth.module'

describe('createJwtOptions', () => {
  it.each([
    ['missing', {}],
    ['empty', { JWT_SECRET: '' }],
    ['only spaces', { JWT_SECRET: '   ' }],
  ])('refuses to start with JWT_SECRET %s', (_case, values) => {
    // Arrange
    const config = new ConfigService(values)

    // Act
    const create = () => createJwtOptions(config)

    // Assert
    expect(create).toThrow('JWT_SECRET is not set')
  })

  it('signs with the JWT_SECRET of the environment', () => {
    // Arrange
    const config = new ConfigService({ JWT_SECRET: 'segredo-falso-de-teste' })

    // Act
    const options = createJwtOptions(config)

    // Assert
    expect(options).toEqual({ secret: 'segredo-falso-de-teste' })
  })
})
