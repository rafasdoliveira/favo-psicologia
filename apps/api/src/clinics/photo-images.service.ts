import { BadRequestException, Injectable } from '@nestjs/common'
import { MAX_PHOTO_BYTES, PHOTO_MESSAGES } from '@favo/shared'
import type { PhotoSize } from '@favo/shared'
import sharp from 'sharp'

const MAX_PIXELS = 50_000_000
/** The longer side, in pixels. */
const SIDES = { small: 640, large: 1600 } as const satisfies Record<PhotoSize, number>
const QUALITY = 80

// Every image uses memory outside the one of Node, on a small server (ADR-029)
sharp.cache(false)
sharp.concurrency(1)

/** Makes what is stored of a photo: two images without where, when and with what it was taken (SPEC-036, AC-5 to AC-7). */
@Injectable()
export class PhotoImagesService {
  private last: Promise<unknown> = Promise.resolve()

  /** One at a time in the whole API. */
  make(file: Buffer): Promise<Record<PhotoSize, Buffer>> {
    const made = this.last.then(() => images(file))
    this.last = made.catch(() => undefined)
    return made
  }
}

async function images(file: Buffer): Promise<Record<PhotoSize, Buffer>> {
  if (file.length > MAX_PHOTO_BYTES) throw refused(PHOTO_MESSAGES.size)
  // By what is in it, before the library that reads many other formats sees it (AC-6)
  if (!isPhoto(file)) throw refused(PHOTO_MESSAGES.file)
  // Only the header is read here; with the limit of the library, a larger one would seem to be a broken file (AC-7)
  const { width, height } = await sharp(file, { limitInputPixels: false }).metadata().catch(broken)
  if (width * height > MAX_PIXELS) throw refused(PHOTO_MESSAGES.size)
  const large = await resized(file, SIDES.large).catch(broken)
  return { large, small: await resized(large, SIDES.small) }
}

function resized(file: Buffer, side: number) {
  return (
    sharp(file, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
      // The turn is in the metadata, which is left out of what is written
      .autoOrient()
      .resize(side, side, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toBuffer()
  )
}

function isPhoto(file: Buffer) {
  const text = (start: number, end: number) => file.toString('latin1', start, end)
  return text(0, 3) === '\xff\xd8\xff' || text(0, 8) === '\x89PNG\r\n\x1a\n' || (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP')
}

function broken(): never {
  throw refused(PHOTO_MESSAGES.file)
}

const refused = (message: string) => new BadRequestException({ message })
