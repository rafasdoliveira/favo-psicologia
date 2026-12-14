import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { AUTH_MESSAGES } from '@favo/shared'
import type { Response } from 'express'

const DEFAULT_MESSAGES: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'Requisição inválida.',
  [HttpStatus.UNAUTHORIZED]: 'Entre para continuar.',
  [HttpStatus.FORBIDDEN]: 'Você não tem acesso a este recurso.',
  [HttpStatus.NOT_FOUND]: 'Recurso não encontrado.',
}

/**
 * Gives every error the body `{ message, ...details }` in pt-BR. Bodies built by Nest itself (they carry
 * `statusCode`) are in English and may echo the request, so they become a generic message for the status.
 */
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name)

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>()
    if (exception instanceof HttpException) {
      const status = exception.getStatus()
      response.status(status).json(this.body(status, exception.getResponse()))
      return
    }
    // Only the name and the call stack: the message of a database error may carry the values of the query
    const error = exception instanceof Error ? exception : new Error('Non-error thrown')
    this.logger.error(`Unexpected ${error.name}`, error.stack?.split('\n').slice(1).join('\n'))
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ message: AUTH_MESSAGES.unexpected })
  }

  private body(status: number, body: string | object) {
    if (typeof body === 'object' && !('statusCode' in body)) return body
    return { message: DEFAULT_MESSAGES[status] ?? AUTH_MESSAGES.unexpected }
  }
}
