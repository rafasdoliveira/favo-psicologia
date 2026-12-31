import { Injectable } from '@nestjs/common'
import type { Place, PlaceResponse, State } from '@favo/shared'
import type { ClinicPlace } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { PhotoAddressesService } from './photo-addresses.service'
import { PHOTO_ORDER } from './photos.service'

/** SPEC-033: where the rooms of an account are; an account has one place. */
@Injectable()
export class PlacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly addresses: PhotoAddressesService,
  ) {}

  async get(accountId: string): Promise<PlaceResponse> {
    const place = await this.prisma.clinicPlace.findUnique({ where: { accountId } })
    return { place: place && toPlace(place), photos: await this.photosOf(accountId) }
  }

  async save(accountId: string, data: Place): Promise<PlaceResponse> {
    const place = await this.prisma.clinicPlace.upsert({ where: { accountId }, create: { accountId, ...data }, update: data })
    return { place: toPlace(place), photos: await this.photosOf(accountId) }
  }

  private async photosOf(accountId: string) {
    const photos = await this.prisma.clinicPhoto.findMany({ where: { accountId, roomId: null }, orderBy: [...PHOTO_ORDER] })
    return photos.map((photo) => this.addresses.photo(photo))
  }
}

function toPlace({ name, zipCode, number, street, district, city, state, amenities }: ClinicPlace): Place {
  return { name, zipCode, number, street, district, city, state: state as State, amenities }
}
