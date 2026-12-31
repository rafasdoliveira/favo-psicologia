import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Photo, PhotoSize } from '@favo/shared'
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { ClinicPhoto } from '../generated/prisma/client'

const HOUR_MS = 60 * 60 * 1000
/** In the same half hour a photo has the same address, or the browser would download it again at each reading of the page. */
const STEP_MS = HOUR_MS / 2

/** An `<img>` cannot send the access token, so the address itself says that the API gave it, for up to 1 hour (SPEC-036, AC-15). */
@Injectable()
export class PhotoAddressesService {
  private readonly key: Buffer

  constructor(config: ConfigService) {
    // A key of its own: a signature made here is good for nothing else
    this.key = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET')).update('photo-addresses').digest()
  }

  photo({ id, caption }: Pick<ClinicPhoto, 'id' | 'caption'>): Photo {
    return { id, caption, small: this.addressOf(id, 'small'), large: this.addressOf(id, 'large') }
  }

  /** How long it is still good for, in seconds; 0 when it is not one of ours or is over. */
  secondsLeft(id: string, size: string, expires: string, signature: string) {
    const expected = this.sign(id, size, expires)
    const given = Buffer.from(signature, 'base64url')
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 0
    return Math.max(0, Math.floor((Number(expires) - Date.now()) / 1000))
  }

  private addressOf(id: string, size: PhotoSize) {
    const expires = String(Math.floor(Date.now() / STEP_MS) * STEP_MS + HOUR_MS)
    return `/api/photos/${id}/${size}?expires=${expires}&signature=${this.sign(id, size, expires).toString('base64url')}`
  }

  private sign(id: string, size: string, expires: string) {
    return createHmac('sha256', this.key).update(`${id} ${size} ${expires}`).digest()
  }
}
