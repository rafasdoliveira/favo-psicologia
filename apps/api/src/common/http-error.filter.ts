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
    const clientStatus = clientErrorStatus(exception)
    if (clientStatus) {
      response.status(clientStatus).json(this.body(clientStatus, { statusCode: clientStatus }))
      return
    }
    // Only the name and the stack frames: the message of a database error, over several lines, may carry
    // the values of the query (e-mails, CRPs, hashes)
    const error = exception instanceof Error ? exception : new Error('Non-error thrown')
    const frames = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line))
    this.logger.error(`Unexpected ${error.name}`, frames.join('\n'))
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ message: AUTH_MESSAGES.unexpected })
  }

  private body(status: number, body: string | object) {
    if (typeof body === 'object' && !('statusCode' in body)) return body
    const fallback = status >= 500 ? AUTH_MESSAGES.unexpected : DEFAULT_MESSAGES[HttpStatus.BAD_REQUEST]
    return { message: DEFAULT_MESSAGES[status] ?? fallback }
  }
}

/** The 4xx status of an error of the request parser (a body too large, a wrong charset), if it is one. */
function clientErrorStatus(exception: unknown) {
  if (typeof exception !== 'object' || exception === null) return undefined
  const { status } = exception as { status?: unknown }
  return typeof status === 'number' && status >= 400 && status < 500 ? status : undefined
}
