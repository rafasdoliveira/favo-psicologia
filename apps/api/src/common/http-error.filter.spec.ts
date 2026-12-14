import { ArgumentsHost, ConflictException, Logger, NotFoundException } from '@nestjs/common'
import { HttpErrorFilter } from './http-error.filter'

function host() {
  const response = { status: jest.fn(), json: jest.fn() }
  response.status.mockReturnValue(response)
  const argumentsHost = { switchToHttp: () => ({ getResponse: () => response }) } as unknown as ArgumentsHost
  return { argumentsHost, response }
}

describe('HttpErrorFilter', () => {
  it('keeps the body the API wrote', () => {
    // Arrange
    const { argumentsHost, response } = host()
    const body = { message: 'Este CRP já está cadastrado.', fields: { crp: 'Este CRP já está cadastrado.' } }

    // Act
    new HttpErrorFilter().catch(new ConflictException(body), argumentsHost)

    // Assert
    expect(response.status).toHaveBeenCalledWith(409)
    expect(response.json).toHaveBeenCalledWith(body)
  })

  it('replaces the English body Nest writes by a message in pt-BR', () => {
    // Arrange
    const { argumentsHost, response } = host()

    // Act
    new HttpErrorFilter().catch(new NotFoundException('Cannot POST /api/x'), argumentsHost)

    // Assert
    expect(response.json).toHaveBeenCalledWith({ message: 'Recurso não encontrado.' })
  })

  it('answers an unexpected error with a generic 500 and logs it without its message', () => {
    // Arrange
    const { argumentsHost, response } = host()
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation()

    // Act
    new HttpErrorFilter().catch(new TypeError('valor ana@exemplo.com'), argumentsHost)

    // Assert
    expect(response.status).toHaveBeenCalledWith(500)
    expect(response.json).toHaveBeenCalledWith({ message: 'Algo deu errado. Tente novamente em instantes.' })
    expect(JSON.stringify(log.mock.calls)).not.toContain('ana@exemplo.com')
    log.mockRestore()
  })

  it('logs no line of a message that runs over several lines, as the Prisma validation errors do', () => {
    // Arrange
    const { argumentsHost } = host()
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation()
    const error = new Error('Invalid prisma.user.create() invocation:\n{\n  data: {\n    email: "ana@exemplo.com",\n    crp: "06/123456"\n  }\n}')

    // Act
    new HttpErrorFilter().catch(error, argumentsHost)

    // Assert
    const logged = JSON.stringify(log.mock.calls)
    expect(logged).not.toContain('ana@exemplo.com')
    expect(logged).not.toContain('06/123456')
    log.mockRestore()
  })

  it('answers a client error of the request parser with its status and a generic message', () => {
    // Arrange
    const { argumentsHost, response } = host()
    const tooLarge = Object.assign(new Error('request entity too large'), { status: 413, type: 'entity.too.large' })

    // Act
    new HttpErrorFilter().catch(tooLarge, argumentsHost)

    // Assert
    expect(response.status).toHaveBeenCalledWith(413)
    expect(response.json).toHaveBeenCalledWith({ message: 'Requisição inválida.' })
  })
})
