import { Controller, Get, NotFoundException, Param, Query, Res, StreamableFile } from '@nestjs/common'
import { PHOTO_MESSAGES, PHOTO_SIZES } from '@favo/shared'
import type { PhotoSize } from '@favo/shared'
import type { Response } from 'express'
import { Public } from '../auth/public.decorator'
import { PhotoAddressesService } from './photo-addresses.service'
import { PhotosService } from './photos.service'

/** The images, for who has an address given by the API (SPEC-036, AC-15): one changed or over is as one that never was. */
@Controller('photos')
export class PhotoFilesController {
  constructor(
    private readonly photos: PhotosService,
    private readonly addresses: PhotoAddressesService,
  ) {}

  @Public()
  @Get(':id/:size')
  async read(@Param('id') id: string, @Param('size') size: string, @Query('expires') expires: unknown, @Query('signature') signature: unknown, @Res({ passthrough: true }) response: Response) {
    const left = typeof expires === 'string' && typeof signature === 'string' ? this.addresses.secondsLeft(id, size, expires, signature) : 0
    if (left === 0 || !isSize(size)) throw new NotFoundException({ message: PHOTO_MESSAGES.notFound })
    const image = await this.photos.read(id, size)
    // Only in the browser of who saw it, and only while the address is good. The app may be on another address (VITE_API_URL)
    response.set({ 'Cache-Control': `private, max-age=${left}`, 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-site' })
    return new StreamableFile(image, { type: 'image/webp', length: image.length })
  }
}

const isSize = (size: string): size is PhotoSize => (PHOTO_SIZES as readonly string[]).includes(size)
