import { BadRequestException, Body, Controller, Delete, HttpCode, HttpStatus, Param, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common'
import { PHOTO_MESSAGES, photoSchema, validate } from '@favo/shared'
import type { PhotoData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { PhotoUploadInterceptor } from './photo-upload.interceptor'
import { PhotosService } from './photos.service'

const photoBody = new SchemaValidationPipe((body) => validate(photoSchema, body))

@Controller('clinic')
@Needs('subletsRooms')
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Post('place/photos')
  @UseInterceptors(PhotoUploadInterceptor)
  addToPlace(@Auth() auth: AuthContext, @UploadedFile() file: { buffer: Buffer } | undefined, @Body(photoBody) body: PhotoData) {
    return this.photos.add(auth.accountId, null, bytesOf(file), body)
  }

  @Post('rooms/:id/photos')
  @UseInterceptors(PhotoUploadInterceptor)
  addToRoom(@Auth() auth: AuthContext, @Param('id') id: string, @UploadedFile() file: { buffer: Buffer } | undefined, @Body(photoBody) body: PhotoData) {
    return this.photos.add(auth.accountId, id, bytesOf(file), body)
  }

  @Put('photos/:id')
  rename(@Auth() auth: AuthContext, @Param('id') id: string, @Body(photoBody) body: PhotoData) {
    return this.photos.rename(auth.accountId, id, body)
  }

  @Delete('photos/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.photos.remove(auth.accountId, id)
  }
}

function bytesOf(file: { buffer: Buffer } | undefined) {
  if (!file) throw new BadRequestException({ message: PHOTO_MESSAGES.file })
  return file.buffer
}
