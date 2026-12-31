import { Module } from '@nestjs/common'
import { PhotoAddressesService } from './photo-addresses.service'
import { PhotoFilesController } from './photo-files.controller'
import { PhotoImagesService } from './photo-images.service'
import { PhotosController } from './photos.controller'
import { PhotosService } from './photos.service'
import { PlacesController } from './places.controller'
import { PlacesService } from './places.service'
import { RentalInvitesController } from './rental-invites.controller'
import { RentalInvitesService } from './rental-invites.service'
import { RentersController } from './renters.controller'
import { RentersService } from './renters.service'
import { RoomsController } from './rooms.controller'
import { RoomsService } from './rooms.service'

@Module({
  controllers: [PlacesController, RoomsController, RentersController, RentalInvitesController, PhotosController, PhotoFilesController],
  providers: [PlacesService, RoomsService, RentersService, RentalInvitesService, PhotosService, PhotoImagesService, PhotoAddressesService],
  exports: [PhotoAddressesService],
})
export class ClinicsModule {}
