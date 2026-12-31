import { Injectable } from '@nestjs/common'
import type { Place, PlaceResponse, State } from '@favo/shared'
import type { ClinicPlace } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

/** SPEC-033: where the rooms of an account are; an account has one place. */
@Injectable()
export class PlacesService {
  constructor(private readonly prisma: PrismaService) {}

  async get(accountId: string): Promise<PlaceResponse> {
    const place = await this.prisma.clinicPlace.findUnique({ where: { accountId } })
    return { place: place && toPlace(place) }
  }

  async save(accountId: string, data: Place): Promise<PlaceResponse> {
    const place = await this.prisma.clinicPlace.upsert({ where: { accountId }, create: { accountId, ...data }, update: data })
    return { place: toPlace(place) }
  }
}

function toPlace({ name, zipCode, number, street, district, city, state, amenities }: ClinicPlace): Place {
  return { name, zipCode, number, street, district, city, state: state as State, amenities }
}
