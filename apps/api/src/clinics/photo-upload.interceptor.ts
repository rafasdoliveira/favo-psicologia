import { BadRequestException, type CallHandler, type ExecutionContext, HttpException, HttpStatus, Injectable, PayloadTooLargeException, UnauthorizedException } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { MAX_PHOTO_BYTES, PHOTO_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import type { Request } from 'express'
import { finalize } from 'rxjs'
import type { AuthContext } from '../auth/access-token.guard'

/** Kept in memory: what is sent never touches the disk of the server. */
const OneFile = FileInterceptor('file', { limits: { files: 1, fileSize: MAX_PHOTO_BYTES, fields: 1, fieldSize: 1024 } })

/** Each one holds up to 10 MB until it is stored: all of them together have to fit in a small server (ADR-029). */
const AT_ONCE = { account: 2, all: 12 }

/** Reads the file of a photo, with what was refused in the words of the screen (SPEC-036, AC-7). */
@Injectable()
export class PhotoUploadInterceptor extends OneFile {
  private readonly held = new Map<string, number>()

  async intercept(context: ExecutionContext, next: CallHandler) {
    const auth = context.switchToHttp().getRequest<Request & { auth?: AuthContext }>().auth
    if (!auth) throw new UnauthorizedException({ message: SESSION_MESSAGES.signInRequired })
    const release = this.hold(auth.accountId)
    try {
      return (await super.intercept(context, next)).pipe(finalize(release))
    } catch (error) {
      release()
      throw new BadRequestException({ message: error instanceof PayloadTooLargeException ? PHOTO_MESSAGES.size : PHOTO_MESSAGES.file })
    }
  }

  /** Before anything of the file is read. */
  private hold(accountId: string) {
    const own = this.held.get(accountId) ?? 0
    const all = [...this.held.values()].reduce((sum, count) => sum + count, 0)
    if (own >= AT_ONCE.account || all >= AT_ONCE.all) throw new HttpException({ message: PHOTO_MESSAGES.busy }, HttpStatus.TOO_MANY_REQUESTS)
    this.held.set(accountId, own + 1)
    return () => {
      const left = (this.held.get(accountId) ?? 1) - 1
      if (left > 0) this.held.set(accountId, left)
      else this.held.delete(accountId)
    }
  }
}
