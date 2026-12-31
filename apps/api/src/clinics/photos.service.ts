import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { CLINIC_MESSAGES, MAX_PHOTOS, PHOTO_MESSAGES, PHOTO_SIZES } from '@favo/shared'
import type { Photo, PhotoData, PhotoSize } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import { isUuid } from '../common/uuid'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { StorageService } from '../storage/storage.service'
import { PhotoAddressesService } from './photo-addresses.service'
import { PhotoImagesService } from './photo-images.service'

/** In the order they were sent. */
export const PHOTO_ORDER = [{ createdAt: 'asc' }, { id: 'asc' }] as const satisfies Prisma.ClinicPhotoOrderByWithRelationInput[]

/** SPEC-036: the photos of the place, with a null room, and of each room. */
@Injectable()
export class PhotosService {
  private readonly logger = new Logger(PhotosService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly images: PhotoImagesService,
    private readonly addresses: PhotoAddressesService,
  ) {}

  async add(accountId: string, roomId: string | null, file: Buffer, { caption }: PhotoData): Promise<Photo> {
    await this.prisma.$transaction((tx) => this.hold(tx, accountId, roomId))
    const images = await this.images.make(file)
    const fileKey = randomUUID()
    try {
      for (const size of PHOTO_SIZES) await this.storage.put(nameOf(fileKey, size), images[size])
      const photo = await this.prisma.$transaction(async (tx) => {
        // Another one may have been stored while this was made (AC-8)
        await this.hold(tx, accountId, roomId)
        return tx.clinicPhoto.create({ data: { accountId, roomId, caption, fileKey } })
      })
      return this.addresses.photo(photo)
    } catch (error) {
      await this.deleteFiles(fileKey)
      throw error
    }
  }

  async rename(accountId: string, id: string, { caption }: PhotoData): Promise<Photo> {
    const [photo] = isUuid(id) ? await this.prisma.clinicPhoto.updateManyAndReturn({ where: { id, accountId }, data: { caption } }) : []
    if (!photo) throw notFound()
    return this.addresses.photo(photo)
  }

  /** The record first: without it, no address opens the photo any more (AC-9). */
  async remove(accountId: string, id: string): Promise<void> {
    const photo = isUuid(id) ? await this.prisma.clinicPhoto.findFirst({ where: { id, accountId }, select: { fileKey: true } }) : null
    if (!photo) throw notFound()
    await this.prisma.clinicPhoto.deleteMany({ where: { id, accountId } })
    await this.deleteFiles(photo.fileKey)
  }

  /** The image an address is of; the signature was already checked. */
  async read(id: string, size: PhotoSize): Promise<Buffer> {
    const photo = await this.prisma.clinicPhoto.findUnique({ where: { id }, select: { fileKey: true } })
    const image = photo && (await this.storage.get(nameOf(photo.fileKey, size)))
    if (!image) throw notFound()
    return image
  }

  /** Checks that there is a place, or this room, and that one more fits; two at the same time wait for each other. */
  private async hold(tx: Prisma.TransactionClient, accountId: string, roomId: string | null) {
    if (roomId === null) {
      const places = await tx.$queryRaw<unknown[]>`SELECT account_id FROM clinic_places WHERE account_id = ${accountId}::uuid FOR NO KEY UPDATE`
      if (places.length === 0) throw new ConflictException({ message: CLINIC_MESSAGES.placeFirst })
    } else {
      const rooms = isUuid(roomId) ? await tx.$queryRaw<unknown[]>`SELECT id FROM rooms WHERE id = ${roomId}::uuid AND account_id = ${accountId}::uuid FOR NO KEY UPDATE` : []
      if (rooms.length === 0) throw new NotFoundException({ message: CLINIC_MESSAGES.roomNotFound })
    }
    const count = await tx.clinicPhoto.count({ where: { accountId, roomId } })
    if (count >= MAX_PHOTOS) throw new ConflictException({ message: PHOTO_MESSAGES.tooMany })
  }

  /** What remains is only a file nobody can reach: it is said in the log, by its key, and stops nothing. */
  private async deleteFiles(fileKey: string) {
    for (const size of PHOTO_SIZES) {
      await this.storage.delete(nameOf(fileKey, size)).catch((error: unknown) => {
        this.logger.error(`File ${nameOf(fileKey, size)} was not deleted (${error instanceof Error ? error.name : 'unknown'})`)
      })
    }
  }
}

const nameOf = (fileKey: string, size: PhotoSize) => `${fileKey}-${size}`
const notFound = () => new NotFoundException({ message: PHOTO_MESSAGES.notFound })
